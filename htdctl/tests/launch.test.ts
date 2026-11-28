import { spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	lstatSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const repo = new URL("../..", import.meta.url).pathname;
const launch = join(repo, "pie", "launch");

const run = (args: ReadonlyArray<string>, env: Record<string, string>) =>
	spawnSync("sh", [launch, ...args], {
		cwd: repo,
		encoding: "utf8",
		env: { ...process.env, ...env },
	});

describe("the seat", () => {
	test("composes the distro once and runs pi in the workspace", () => {
		const seat = mkdtempSync(join(tmpdir(), "pie-seat-"));
		const ws = mkdtempSync(join(tmpdir(), "pie-ws-"));
		const result = run(["run", "state"], {
			PIE_HOME: seat,
			PIE_WORKSPACE: ws,
			PI_BIN: "/bin/echo",
		});
		expect(result.status).toBe(0);
		expect(result.stdout.trim()).toBe("run state");
		for (const file of [
			"APPEND_SYSTEM.md",
			"settings.json",
			"skills/htdctl/SKILL.md",
			"skills/program/SKILL.md",
			"SEED",
			"SEED_VERSION",
		]) {
			expect(existsSync(join(seat, file))).toBe(true);
		}
		// The provider credentials are pi's: a link when the source exists,
		// never a copy.
		if (existsSync(join(seat, "auth.json"))) {
			expect(lstatSync(join(seat, "auth.json")).isSymbolicLink()).toBe(true);
		}
	});

	test("does not overwrite a seat file on launch", () => {
		const seat = mkdtempSync(join(tmpdir(), "pie-seat-"));
		const ws = mkdtempSync(join(tmpdir(), "pie-ws-"));
		const env = {
			PIE_HOME: seat,
			PIE_WORKSPACE: ws,
			PI_BIN: "/bin/echo",
			HTDCTL: join(repo, "htdctl", "dist", "cli.js"),
		};
		expect(run([], env).status).toBe(0);
		writeFileSync(join(seat, "APPEND_SYSTEM.md"), "the player's own prompt\n");
		expect(run([], env).status).toBe(0);
		expect(readFileSync(join(seat, "APPEND_SYSTEM.md"), "utf8")).toBe(
			"the player's own prompt\n",
		);
	});

	test("update keeps the player's edits and moves the untouched seeds", () => {
		const seat = mkdtempSync(join(tmpdir(), "pie-seat-"));
		const ws = mkdtempSync(join(tmpdir(), "pie-ws-"));
		const distro = mkdtempSync(join(tmpdir(), "pie-distro-"));
		// A synthetic distro: the seat composes from it, then the distro's
		// skill changes — the untouched seat copy moves, the edited one stays.
		cpSync(join(repo, "pie"), distro, { recursive: true });
		const env = {
			PIE_HOME: seat,
			PIE_WORKSPACE: ws,
			PI_BIN: "/bin/echo",
			PIE_DISTRO: distro,
			HTDCTL: join(repo, "htdctl", "dist", "cli.js"),
		};
		expect(run([], env).status).toBe(0);
		const player = "the player's own settings\n";
		writeFileSync(join(seat, "settings.json"), player);
		writeFileSync(
			join(distro, "skills/htdctl/SKILL.md"),
			"---\nname: htdctl\ndescription: new\n---\n",
		);
		const result = run(["update"], env);
		expect(result.status).toBe(0);
		expect(readFileSync(join(seat, "settings.json"), "utf8")).toBe(player);
		expect(readFileSync(join(seat, "skills/htdctl/SKILL.md"), "utf8")).toBe(
			"---\nname: htdctl\ndescription: new\n---\n",
		);
	});

	test("where names the distro, seat, workspace, and htdctl", () => {
		const seat = mkdtempSync(join(tmpdir(), "pie-seat-"));
		const result = run(["where"], { PIE_HOME: seat });
		expect(result.status).toBe(0);
		expect(result.stdout).toContain("seat");
		expect(result.stdout).toContain("htdctl");
		expect(result.stdout).toContain("dist/");
	});

	test("a missing pi exits 2 with the install line", () => {
		const seat = mkdtempSync(join(tmpdir(), "pie-seat-"));
		const result = spawnSync("/bin/sh", [launch], {
			cwd: repo,
			encoding: "utf8",
			env: {
				...process.env,
				PIE_HOME: seat,
				PI_BIN: "/nonexistent/pi",
				PATH: "/usr/bin:/bin",
			},
		});
		expect(result.status).toBe(2);
		expect(result.stderr).toContain("pi not found");
	});
});
