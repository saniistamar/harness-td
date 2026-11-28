// Text output. Every verb ends with the stamp line (024 D1); the formats
// here are the door's contract, pinned by the golden tests.

import economyJson from "../../data/game/economy.json" with { type: "json" };
import { ageText, clockText, stampLine } from "./stamp.js";
import type {
	BoardData,
	CatalogData,
	FeedData,
	FeedRowData,
	JoinOutcome,
	StateData,
	WriteResult,
} from "./types.js";

/** The rate table the run's rate is fixed from at start (027 D6, R28):
 *  one entry per seat, shown in pregame as the pending rate. */
const RATE_TABLE = economyJson.rateByRosterSize as ReadonlyArray<number>;

const pendingRate = (rosterSize: number): string =>
	`×${RATE_TABLE[rosterSize - 1] ?? RATE_TABLE[RATE_TABLE.length - 1]}`;

/** The line's voice: the world's own rows carry actor 0, the reader's
 *  rows say `you`, everyone else rides their roster name (027 R19). */
export function voiceTag(
	row: Pick<FeedRowData, "kind" | "actor">,
	me?: number,
	names?: Readonly<Record<string, string>>,
): string {
	const actor = typeof row.actor === "number" ? row.actor : 0;
	if (actor === 0) return "world";
	if (me !== undefined && actor === me) return "you";
	return names?.[String(actor)] ?? `p${actor}`;
}

const pct = (value: number): string => `${Math.round(value)}%`;
const credits = (value: number): string => `${Math.round(value)}`;
const signed = (value: number): string =>
	value >= 0 ? `+${Math.round(value)}` : `${Math.round(value)}`;

export function feedLine(
	row: FeedRowData,
	runStartTick: number,
	me?: number,
	names?: Readonly<Record<string, string>>,
): string {
	return `${clockText(row.tick, runStartTick)} ${voiceTag(row, me, names)} ${row.kind} · ${row.text}`;
}

export function renderFeed(
	data: FeedData,
	stamp: string,
	me?: number,
	names?: Readonly<Record<string, string>>,
): string {
	const lines: Array<string> = [];
	if (data.rows.length === 0) {
		lines.push("no rows yet");
	} else {
		for (const row of data.rows) {
			lines.push(feedLine(row, data.runStartTick, me, names));
		}
	}
	lines.push(stamp);
	return lines.join("\n");
}

export function renderState(data: StateData): string {
	const lines: Array<string> = [];
	const w = data.world;
	if (w === null) {
		lines.push("no world yet · the sim issues one at init");
		lines.push(stampLine(data.stamp));
		return lines.join("\n");
	}
	const names: Record<string, string> = {};
	for (const seat of data.roster) names[String(seat.id)] = seat.name;
	const me = data.you?.id;
	if (w.phase === "pregame") {
		lines.push("pregame · the world waits for start");
		lines.push(
			`htd start begins the run · roster ${data.roster.length}${
				data.roster.length > 0
					? ` · rate ${pendingRate(data.roster.length)}`
					: ""
			}`,
		);
	} else {
		lines.push(
			`wave ${w.wave} · run ${w.run} · ${w.clock} · best ${w.highest}${
				w.boss ? " · boss round" : ""
			}`,
		);
		lines.push(
			[
				`budget ${w.budget ?? "—"}`,
				`slots ${w.slots}`,
				`approach ${w.approach === null ? "—" : `${w.approach}u`}`,
			].join(" · "),
		);
	}
	const vitals = [`health ${pct(w.health)}`];
	if (w.credits !== null) {
		vitals.push(`credits ${credits(w.credits)}`);
		if (w.incomePerMin !== null) vitals.push(`income +${w.incomePerMin}/min`);
	}
	lines.push(vitals.join(" · "));
	if (data.you !== null) {
		lines.push(
			[
				`energy ${w.energyLive}/${w.energyCap}${
					w.energyReserved > 0 ? ` (+${w.energyReserved} staged)` : ""
				}`,
				`towers ${w.towers}/${w.towerCap}`,
				`next place ${credits(w.nextPlace)}`,
			].join(" · "),
		);
	}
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
		health: 100,
		credits: data.epochs[0]?.counters.credits ?? 0,
	};
	for (const epoch of data.epochs) {
		const c = epoch.counters;
		lines.push(
			[
				`epoch · tick ${epoch.tick}`,
				`wave ${c.wave} (${signed(c.wave - previous.wave)})`,
				`${signed(c.kills - previous.kills)} kills`,
				`${signed(c.leaks - previous.leaks)} leaks`,
				`${signed(c.health - previous.health)}% health`,
				`${signed(c.credits - previous.credits)} credits`,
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

	lines.push(
		`roster ${data.roster.length}${data.you === null ? "" : ` · you are ${data.you.name}`}`,
	);
	if (data.roster.length === 0) lines.push("  —");
	for (const seat of data.roster) {
		lines.push(
			`  ${seat.id} ${seat.name} ${seat.colour} · ${credits(seat.credits)}c${
				seat.id === me ? " · you" : ""
			}`,
		);
	}

	lines.push("towers");
	if (data.towers.length === 0) lines.push("  —");
	for (const m of data.towers) {
		const mark = m.staged ? "□" : "■";
		const state = [
			m.live ? "live" : "idle",
			...(m.staged ? ["staged"] : []),
		].join(" · ");
		lines.push(
			`  ${m.id} ${mark} (${Math.round(m.x)}, ${Math.round(m.y)}) · ${m.ownerName} ${m.ownerColour}${
				m.mine ? " · yours" : ""
			} · ${state} · ${m.draw}e · ${m.label ?? "—"}${
				(m.node ?? "").length > 0 ? ` · node ${m.node}` : ""
			}`,
		);
	}

	if (data.ladders !== null) {
		lines.push(
			`ladders ${data.ladders
				.map((ladder) => {
					const next =
						ladder.cost === null ? "maxed" : `next ${credits(ladder.cost)}c`;
					return `${ladder.node.replace("Tier", "")} t${ladder.tier} · cap ${ladder.cap} · ${next}`;
				})
				.join(" · ")}`,
		);
	}

	lines.push("feed");
	if (data.feedTail.length === 0) lines.push("  —");
	for (const row of data.feedTail) {
		lines.push(`  ${feedLine(row, w.runStartTick, me, names)}`);
	}
	lines.push(stampLine(data.stamp));
	return lines.join("\n");
}

export function renderPrograms(
	towers: ReadonlyArray<{
		readonly id: number;
		readonly live: boolean;
		readonly staged: boolean;
		readonly program: string;
		readonly pending: string;
	}>,
	stamp: string,
): string {
	const lines: Array<string> = [];
	for (const tower of towers) {
		lines.push(
			`tower ${tower.id} · ${tower.live ? "live" : "idle"}${
				tower.staged ? " · staged" : ""
			}`,
		);
		if (tower.live) {
			try {
				lines.push(JSON.stringify(JSON.parse(tower.program), null, 2));
			} catch {
				lines.push(tower.program);
			}
		}
		if (tower.staged) {
			lines.push("staged:");
			try {
				lines.push(JSON.stringify(JSON.parse(tower.pending), null, 2));
			} catch {
				lines.push(tower.pending);
			}
		}
	}
	if (towers.length === 0) lines.push("no towers");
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

/** A write's two lines: the verdict and the stamp. */
export function renderWrite(write: WriteResult, stamp: string): string {
	const parts = write.ok
		? ["ok", ...(write.row === null ? [] : [write.row.text])]
		: [
				"refused",
				write.code ?? "E_REFUSED",
				...(write.message === null ? [] : [write.message]),
			];
	return `${parts.filter((part) => part.length > 0).join(" · ")}\n${stamp}`;
}

/** The minted seat (027 R4): the id and colour `join` prints. */
export function renderJoin(player: JoinOutcome, stamp: string): string {
	return `joined · player ${player.id} · ${player.name} · ${player.colour}\n${stamp}`;
}

/** The watch's pregame line (027 D13): it blocks here, then streams. */
export const WATCH_WAIT_LINE =
	"pregame · the world waits for start · this watch streams when it runs";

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
	for (const tower of data.towers) {
		at(grid, col(tower.x), row(tower.y), tower.staged ? "□" : "■");
	}
	const body = grid.map((line) => line.join("").replace(/\s+$/, ""));
	body.push(
		"legend ◉ core · ■ live · □ staged · ▲ chaser · Y swarm",
		`       ⬡ tank · O shield · wave ${data.wave} · health ${pct(data.health)}`,
	);
	return body.join("\n");
}
