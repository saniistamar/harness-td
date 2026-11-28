// Text output. Every verb ends with the stamp line (024 D1); the formats
// here are the door's contract, pinned by the golden tests.

import { ageText, clockText, stampLine } from "./stamp.js";
import type {
	BoardData,
	CatalogData,
	JournalData,
	JournalRowData,
	StateData,
} from "./types.js";

export const VOICE_KINDS: Record<string, true> = {
	leak: true,
	tower_death: true,
	wave_clear: true,
};

export function voiceTag(kind: string): "you" | "world" {
	return VOICE_KINDS[kind] === true ? "world" : "you";
}

const pct = (value: number): string => `${Math.round(value)}%`;
const credits = (value: number): string => `${Math.round(value)}`;
const signed = (value: number): string =>
	value >= 0 ? `+${Math.round(value)}` : `${Math.round(value)}`;

export function renderState(data: StateData): string {
	const lines: Array<string> = [];
	const w = data.world;
	if (w === null) {
		lines.push("no world yet · the module issues one at init");
		lines.push(stampLine(data.stamp));
		return lines.join("\n");
	}
	lines.push(`wave ${w.wave} · run ${w.run} · ${w.clock} · best ${w.highest}`);
	lines.push(
		[
			`budget ${w.budget ?? "—"}`,
			`slots ${w.slots}`,
			`approach ${w.approach === null ? "—" : `${w.approach}u`}`,
		].join(" · "),
	);
	lines.push(
		[
			`integrity ${pct(w.integrity)}`,
			`resource ${credits(w.resource)}`,
			`income ${w.incomePerMin === null ? "—" : `+${w.incomePerMin}/min`}`,
		].join(" · "),
	);
	lines.push(
		[
			`energy ${w.energyLive}/${w.energyCap}${
				w.energyReserved > 0 ? ` (+${w.energyReserved} staged)` : ""
			}`,
			`modules ${w.modules}/${w.moduleCap}`,
			`next place ${credits(w.nextPlace)}`,
		].join(" · "),
	);
	lines.push(
		[
			`kills ${w.kills}`,
			`wave kills ${w.waveKills}`,
			`pool left ${Math.round(w.bountyLeft)}`,
			`leaks ${w.leaks}`,
			`restarts ${w.restarts}`,
		].join(" · "),
	);
	if (data.modifier !== null) {
		lines.push(
			[
				`event ${data.modifier.event}`,
				`hp ×${data.modifier.hpMult}`,
				`speed ×${data.modifier.speedMult}`,
				`spawn ×${data.modifier.spawnMult}`,
				...(data.modifier.elites ? ["elites"] : []),
			].join(" · "),
		);
	}
	if (data.splits.length > 0) {
		lines.push(
			`splits ${data.splits
				.map(
					(split) =>
						`w${split.wave} ${clockText(split.clearTick, w.runStartTick)} +${split.restarts}`,
				)
				.join(" · ")}`,
		);
	}

	let previous = {
		wave: 1,
		kills: 0,
		leaks: 0,
		integrity: 100,
		resource: data.epochs[0]?.counters.resource ?? 0,
	};
	for (const epoch of data.epochs) {
		const c = epoch.counters;
		lines.push(
			[
				`epoch · tick ${epoch.tick}`,
				`wave ${c.wave} (${signed(c.wave - previous.wave)})`,
				`${signed(c.kills - previous.kills)} kills`,
				`${signed(c.leaks - previous.leaks)} leaks`,
				`${signed(c.integrity - previous.integrity)}% integrity`,
				`${signed(c.resource - previous.resource)} resource`,
			].join(" · "),
		);
		previous = c;
	}

	const read = data.sinceLastRead;
	if (read !== null) {
		lines.push(
			[
				`since your last read · wave ${signed(w.wave - read.wave)}`,
				`${signed(w.kills - read.kills)} kills`,
				`${signed(w.leaks - read.leaks)} leaks`,
			].join(" · "),
		);
	}

	if (data.mind !== null) {
		const answers =
			data.mind.answers.length === 0
				? "no answers"
				: data.mind.answers
						.map((a) => `${a.source} ${ageText(a.ageMs)} ago`)
						.join(" · ");
		lines.push(
			`mind oracle ${data.mind.degraded ? "degraded" : "ok"} · ${answers}`,
		);
	}

	lines.push("modules");
	if (data.modules.length === 0) lines.push("  —");
	for (const m of data.modules) {
		const mark = m.staged ? "□" : "■";
		const state = [
			m.live ? "live" : "idle",
			...(m.staged ? ["staged"] : []),
		].join(" · ");
		lines.push(
			`  ${m.id} ${mark} (${Math.round(m.x)}, ${Math.round(m.y)}) · ${state} · ${m.draw}e · ${
				m.label ?? "—"
			}${(m.node ?? "").length > 0 ? ` · node ${m.node}` : ""}`,
		);
	}

	const owned =
		data.tree.owned.length <= 8
			? data.tree.owned.join(" ")
			: `${data.tree.owned.slice(0, 8).join(" ")} …`;
	lines.push(
		`tree ${data.tree.earnedNodes}/${data.tree.totalNodes}${owned.length > 0 ? ` · ${owned}` : ""}`,
	);

	lines.push("journal");
	if (data.journalTail.length === 0) lines.push("  —");
	for (const row of data.journalTail) {
		lines.push(`  ${journalLine(row, w.runStartTick)}`);
	}
	lines.push(stampLine(data.stamp));
	return lines.join("\n");
}

export function journalLine(row: JournalRowData, runStartTick: number): string {
	return `${clockText(row.tick, runStartTick)} ${voiceTag(row.kind)} ${row.kind} · ${row.text}`;
}

export function renderJournal(data: JournalData, stamp: string): string {
	const lines: Array<string> = [];
	if (data.rows.length === 0) {
		lines.push("no rows yet");
	} else {
		for (const row of data.rows)
			lines.push(journalLine(row, data.runStartTick));
	}
	lines.push(stamp);
	return lines.join("\n");
}

interface RowRecord {
	readonly id?: unknown;
	readonly label?: unknown;
	readonly name?: unknown;
	readonly family?: unknown;
	readonly key?: unknown;
}

function rowLabel(json: string, id: string): string {
	try {
		const record = JSON.parse(json) as RowRecord;
		for (const key of ["label", "name", "family", "key"] as const) {
			const value = record[key];
			if (typeof value === "string" && value.length > 0) return value;
		}
	} catch {
		// A row the client cannot parse prints its id alone.
	}
	return id;
}

export function renderPrograms(
	modules: ReadonlyArray<{
		readonly id: number;
		readonly live: boolean;
		readonly staged: boolean;
		readonly program: string;
		readonly pending: string;
	}>,
	stamp: string,
): string {
	const lines: Array<string> = [];
	for (const module of modules) {
		lines.push(
			`module ${module.id} · ${module.live ? "live" : "idle"}${
				module.staged ? " · staged" : ""
			}`,
		);
		if (module.live) {
			try {
				lines.push(JSON.stringify(JSON.parse(module.program), null, 2));
			} catch {
				lines.push(module.program);
			}
		}
		if (module.staged) {
			lines.push("staged:");
			try {
				lines.push(JSON.stringify(JSON.parse(module.pending), null, 2));
			} catch {
				lines.push(module.pending);
			}
		}
	}
	if (modules.length === 0) lines.push("no modules");
	lines.push(stamp);
	return lines.join("\n");
}

export function renderCatalog(data: CatalogData): string {
	const lines: Array<string> = [];
	if (data.single) {
		lines.push(
			JSON.stringify(JSON.parse(data.rows[0]?.json ?? "null"), null, 2),
		);
		return lines.join("\n");
	}
	lines.push(
		`${data.name} · ${data.count} ${data.count === 1 ? "record" : "records"}`,
	);
	for (const row of data.rows) {
		// The pricing fields ride the list line: a node's energy and its
		// ticks are what a program budget turns on.
		let extra = "";
		try {
			const record = JSON.parse(row.json) as {
				energy?: unknown;
				ticks?: unknown;
				cost?: unknown;
				fields?: unknown;
			};
			if (typeof record.energy === "number") extra += ` · ${record.energy}e`;
			if (typeof record.ticks === "number") extra += ` · ${record.ticks}t`;
			if (typeof record.cost === "number") extra += ` · ${record.cost}c`;
			if (
				typeof record.fields === "object" &&
				record.fields !== null &&
				!Array.isArray(record.fields)
			) {
				const names = Object.keys(record.fields);
				if (names.length > 0) extra += ` · ${names.join("/")}`;
			}
		} catch {
			// A row the client cannot parse prints its id alone.
		}
		lines.push(`  ${row.id} · ${rowLabel(row.json, row.id)}${extra}`);
	}
	return lines.join("\n");
}

// ---- the text arena (024 P2.7) ----

const COLS = 80;
const ROWS = 28;
const CX = 40;
const CY = 14;

const col = (x: number): number => Math.round(CX + (x / 800) * 26);
const row = (y: number): number => Math.round(CY - (y / 800) * 13);

const ENEMY_MARK: Record<string, string> = {
	chaser: "▲",
	swarm: "Y",
	tank: "⬡",
	shield: "O",
};

const at = (
	grid: Array<Array<string>>,
	c: number,
	r: number,
	mark: string,
): void => {
	if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
	const line = grid[r];
	if (line === undefined) return;
	line[c] = mark;
};

const atEmpty = (
	grid: Array<Array<string>>,
	c: number,
	r: number,
	mark: string,
): void => {
	if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
	const line = grid[r];
	if (line === undefined || line[c] !== " ") return;
	line[c] = mark;
};

export function renderBoard(data: BoardData): string {
	const grid: Array<Array<string>> = Array.from({ length: ROWS }, () =>
		Array.from({ length: COLS }, () => " "),
	);
	// The rim: dots every 3°, plus marks at the cardinals.
	for (let deg = 0; deg < 360; deg += 3) {
		const rad = (deg * Math.PI) / 180;
		const cardinal = deg % 90 === 0;
		at(
			grid,
			col(Math.cos(rad) * 800),
			row(Math.sin(rad) * 800),
			cardinal ? "+" : "·",
		);
	}
	// The approach cue: the latest fired spawn's bearing, three cells in.
	const spawn = data.spawns.reduce<{ tick: number; bearing: number } | null>(
		(acc, s) => (acc === null || s.tick >= acc.tick ? s : acc),
		null,
	);
	if (spawn !== null) {
		for (let step = 0; step < 3; step += 1) {
			const radius = 800 - step * 160;
			atEmpty(
				grid,
				col(Math.cos(spawn.bearing) * radius),
				row(Math.sin(spawn.bearing) * radius),
				step === 2 ? ">" : "─",
			);
		}
	}
	for (const enemy of data.enemies) {
		at(grid, col(enemy.x), row(enemy.y), ENEMY_MARK[enemy.kind] ?? "?");
	}
	at(grid, CX, CY, "◉");
	for (const module of data.modules) {
		at(grid, col(module.x), row(module.y), module.staged ? "□" : "■");
	}
	const body = grid.map((line) => line.join("").replace(/\s+$/, ""));
	body.push(
		"legend ◉ tower · ■ live · □ staged · ▲ chaser · Y swarm",
		`       ⬡ tank · O shield · wave ${data.wave} · integrity ${pct(data.integrity)}`,
	);
	return body.join("\n");
}
