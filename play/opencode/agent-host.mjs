#!/usr/bin/env node
// The seat's front door. The sprite's public port carries the player's own
// site at `/`, and the opencode web UI under `/agent`. opencode itself runs
// on loopback only; this proxy strips the prefix, rewrites the SPA's root
// URLs and patches its single base-path constant, so the stock 2.4.2 UI
// works behind a subpath without a fork.
//
//   PORT            public port (default 8080)
//   OPENCODE_PORT   opencode backend (default 4096)
//   SITE_DIR        the player's published site (default ~/site)
//
// A missing site says how to publish one; the agent UI stays available.

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { extname, join, normalize, resolve } from "node:path";
import { homedir } from "node:os";

const PORT = Number(process.env.PORT ?? 8080);
const OPENCODE_PORT = Number(process.env.OPENCODE_PORT ?? 4096);
const SITE_DIR = resolve(process.env.SITE_DIR ?? join(homedir(), "site"));
const AGENT = "/agent";

const MIME = {
	".html": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".ico": "image/x-icon",
	".woff": "font/woff",
	".woff2": "font/woff2",
	".txt": "text/plain; charset=utf-8",
	".webmanifest": "application/manifest+json",
};

const placeholder = `<!doctype html>
<meta charset="utf-8">
<title>publish your site</title>
<style>
  html,body{height:100%;margin:0}
  body{display:grid;place-items:center;background:#1a1210;color:#f2e4cf;
       font:15px/1.5 ui-monospace,monospace}
  a{color:#e0a24a}
  main{max-width:34rem;padding:2rem}
</style>
<main>
  <p>This sprite is yours.</p>
  <p>Write a site into <code>~/site</code> (an <code>index.html</code> is
  enough) and it appears here.</p>
  <p><a href="/agent/">the agent seat</a></p>
</main>`;

const contentType = (path) => MIME[extname(path).toLowerCase()] ?? "application/octet-stream";

const serveStatic = (req, res) => {
	const raw = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
	const rel = normalize(raw).replace(/^(\.\.[/\\])+/, "");
	const candidate = resolve(SITE_DIR, `.${rel}`);
	if (!candidate.startsWith(SITE_DIR)) {
		res.writeHead(403).end("forbidden");
		return;
	}
	const file =
		existsSync(candidate) && statSync(candidate).isFile()
			? candidate
			: join(SITE_DIR, "index.html");
	if (!existsSync(file)) {
		res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
		res.end(placeholder);
		return;
	}
	res.writeHead(200, { "content-type": contentType(file) });
	createReadStream(file).pipe(res);
};

const rewriteHtml = (html) =>
	html
		.replaceAll('href="/', `href="${AGENT}/`)
		.replaceAll('src="/', `src="${AGENT}/`)
		.replaceAll("'/'", `'${AGENT}/'`);

const patchAsset = (path, body) => {
	if (!path.startsWith("/_assets/") || !path.endsWith(".js")) return body;
	const needle = "X1=Z1(`/`)";
	return body.includes(needle)
		? body.replace(needle, `X1=Z1(\`${AGENT}\`)`)
		: body;
};

const proxy = (req, res) => {
	const target = (req.url ?? "/").slice(AGENT.length) || "/";
	const headers = { ...req.headers, host: `127.0.0.1:${OPENCODE_PORT}` };
	// The rewrite needs plain text: never ask the backend to compress.
	delete headers["accept-encoding"];
	const upstream = request(
		{
			hostname: "127.0.0.1",
			port: OPENCODE_PORT,
			path: target,
			method: req.method,
			headers,
		},
		(up) => {
			const path = target.split("?")[0] ?? "/";
			const type = up.headers["content-type"] ?? "";
			if (type.includes("text/html")) {
				const chunks = [];
				up.on("data", (chunk) => chunks.push(chunk));
				up.on("end", () => {
					const body = rewriteHtml(Buffer.concat(chunks).toString("utf8"));
					const headers = { ...up.headers };
					delete headers["content-encoding"];
					delete headers["transfer-encoding"];
					delete headers["content-length"];
					delete headers["connection"];
					res.writeHead(up.statusCode ?? 502, {
						...headers,
						"content-type": "text/html; charset=utf-8",
						"content-length": Buffer.byteLength(body),
					});
					res.end(body);
				});
				return;
			}
			if (path.startsWith("/_assets/") && path.endsWith(".js")) {
				const chunks = [];
				up.on("data", (chunk) => chunks.push(chunk));
				up.on("end", () => {
					const body = patchAsset(path, Buffer.concat(chunks).toString("utf8"));
					const headers = { ...up.headers };
					delete headers["content-encoding"];
					delete headers["transfer-encoding"];
					delete headers["content-length"];
					delete headers["connection"];
					res.writeHead(up.statusCode ?? 502, {
						...headers,
						"content-type": "text/javascript; charset=utf-8",
						"content-length": Buffer.byteLength(body),
					});
					res.end(body);
				});
				return;
			}
			res.writeHead(up.statusCode ?? 502, up.headers);
			up.pipe(res);
		},
	);
	upstream.on("error", () => {
		if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" });
		res.end("the agent seat is not up");
	});
	req.pipe(upstream);
};

const server = createServer((req, res) => {
	const path = req.url ?? "/";
	if (path === AGENT || path.startsWith(`${AGENT}/`)) {
		proxy(req, res);
		return;
	}
	if (req.method !== "GET" && req.method !== "HEAD") {
		res.writeHead(405).end("method not allowed");
		return;
	}
	serveStatic(req, res);
});

server.on("upgrade", (req, socket, head) => {
	const path = req.url ?? "/";
	if (!path.startsWith(`${AGENT}/`)) {
		socket.destroy();
		return;
	}
	const upstream = connect(OPENCODE_PORT, "127.0.0.1", () => {
		const target = path.slice(AGENT.length) || "/";
		const headers = Object.entries(req.headers)
			.map(([key, value]) => `${key}: ${value}`)
			.join("\r\n");
		upstream.write(
			`${req.method} ${target} HTTP/1.1\r\n${headers}\r\n\r\n`,
		);
		if (head.length > 0) upstream.write(head);
		upstream.pipe(socket);
		socket.pipe(upstream);
	});
	upstream.on("error", () => socket.destroy());
});

server.listen(PORT, "0.0.0.0", () => {
	console.log(`agent host on :${PORT} · site ${SITE_DIR} · opencode :${OPENCODE_PORT}`);
});
