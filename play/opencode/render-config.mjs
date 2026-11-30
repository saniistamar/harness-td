#!/usr/bin/env node
// Render the seat's opencode config from the connectors this sprite can see.
//
// The Sprites gateway authenticates by the calling sprite's identity, so this
// must run inside the sprite. Discovery is the gateway list: it returns only
// the connectors whose access policy admits this sprite. No connector ID,
// gateway URL, or provider key is committed here.
//
// Free opencode models are the baseline. Ollama and OpenRouter are additive:
// each becomes a provider only when its connector is present and the model
// list answers. HTD_MODEL overrides the default; `sprite-ollama/<model>` and
// `sprite-openrouter/<model>` are the ids the generated providers use.

import { writeFileSync } from "node:fs";

const GATEWAY_LIST = "https://api.sprites.dev/v1/gateway/list";
const FREE_MODEL = "opencode/deepseek-v4.1-flash-free";
const FETCH_TIMEOUT_MS = 8_000;

const out = (() => {
	const index = process.argv.indexOf("--out");
	return index >= 0 ? process.argv[index + 1] : null;
})();

if (!out) {
	console.error("usage: render-config.mjs --out <opencode.jsonc>");
	process.exit(2);
}

const fetchJson = async (url, init = {}) => {
	const response = await fetch(url, {
		...init,
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
	});
	if (!response.ok) throw new Error(`${response.status} ${url}`);
	return response.json();
};

const gateways = await fetchJson(GATEWAY_LIST).catch((error) => {
	console.warn(`[seat] connector discovery skipped: ${error.message}`);
	return { connections: [] };
});

const connections = Array.isArray(gateways.connections)
	? gateways.connections
	: [];

const providers = {};
const available = ["free"];

for (const connection of connections) {
	if (connection.provider === "ollama" && connection.gateway_base_url) {
		const base = connection.gateway_base_url.replace(/\/$/, "");
		try {
			const tags = await fetchJson(`${base}/api/tags`);
			const models = Object.fromEntries(
				(tags.models ?? [])
					.map((model) => String(model.name ?? ""))
					.filter(Boolean)
					.sort()
					.map((name) => [name, { name }]),
			);
			if (Object.keys(models).length === 0) {
				throw new Error("the Ollama connector listed no models");
			}
			const selected = process.env.HTD_MODEL?.startsWith("sprite-ollama/")
				? process.env.HTD_MODEL.slice("sprite-ollama/".length)
				: process.env.HTD_OLLAMA_MODEL;
			if (selected) models[selected] = { name: selected };
			providers["sprite-ollama"] = {
				name: "Ollama (Sprites connector)",
				package: "@opencode/ai/providers/openai-compatible",
				settings: { baseURL: `${base}/v1` },
				models,
			};
			available.push("ollama");
		} catch (error) {
			console.warn(`[seat] Ollama connector skipped: ${error.message}`);
			if (process.env.HTD_OLLAMA_MODEL) {
				providers["sprite-ollama"] = {
					name: "Ollama (Sprites connector)",
					package: "@opencode/ai/providers/openai-compatible",
					settings: { baseURL: `${base}/v1` },
					models: {
						[process.env.HTD_OLLAMA_MODEL]: {
							name: process.env.HTD_OLLAMA_MODEL,
						},
					},
				};
				available.push("ollama");
			}
		}
	}

	if (connection.provider === "openrouter" && connection.gateway_base_url) {
		const base = connection.gateway_base_url.replace(/\/$/, "");
		try {
			const list = await fetchJson(`${base}/v1/models`);
			const models = Object.fromEntries(
				(list.data ?? [])
					.map((model) => String(model.id ?? ""))
					.filter(Boolean)
					.sort()
					.map((id) => [id, { name: id }]),
			);
			if (Object.keys(models).length === 0) {
				throw new Error("the OpenRouter connector listed no models");
			}
			const selected = process.env.HTD_MODEL?.startsWith("sprite-openrouter/")
				? process.env.HTD_MODEL.slice("sprite-openrouter/".length)
				: process.env.HTD_OPENROUTER_MODEL;
			if (selected) models[selected] = { name: selected };
			providers["sprite-openrouter"] = {
				name: "OpenRouter (Sprites connector)",
				package: "@opencode/ai/providers/openai-compatible",
				settings: { baseURL: `${base}/v1` },
				models,
			};
			available.push("openrouter");
		} catch (error) {
			console.warn(`[seat] OpenRouter connector skipped: ${error.message}`);
			if (process.env.HTD_OPENROUTER_MODEL) {
				providers["sprite-openrouter"] = {
					name: "OpenRouter (Sprites connector)",
					package: "@opencode/ai/providers/openai-compatible",
					settings: { baseURL: `${base}/v1` },
					models: {
						[process.env.HTD_OPENROUTER_MODEL]: {
							name: process.env.HTD_OPENROUTER_MODEL,
						},
					},
				};
				available.push("openrouter");
			}
		}
	}
}

const first = (provider) => {
	const models = Object.keys(providers[provider]?.models ?? {});
	return models.length > 0 ? `${provider}/${models[0]}` : null;
};

const defaultModel =
	process.env.HTD_MODEL ||
	(process.env.HTD_NO_FREE === "1"
		? first("sprite-ollama") ?? first("sprite-openrouter")
		: FREE_MODEL);

if (!defaultModel) {
	console.error(
		"[seat] no model: set HTD_MODEL, add an Ollama/OpenRouter connector, or allow the free tier",
	);
	process.exit(1);
}

const config = {
	$schema: "https://opencode.ai/config.json",
	model: defaultModel,
	default_agent: "build",
	instructions: [
		"~/.config/opencode/SYSTEM.md",
		"~/.config/opencode/SEAT.md",
		"~/AGENTS.md",
	],
	...(Object.keys(providers).length > 0 ? { providers } : {}),
};

writeFileSync(out, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
console.log(
	`[seat] model ${defaultModel} · providers ${available.join(",")}`,
);
