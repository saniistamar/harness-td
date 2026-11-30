import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { q } from "./shell.ts";

export const REPO_URL = "https://github.com/saniistamar/harness-td.git";

/**
 * The git flow clones HEAD; the paste flow has no `.git` and clones the
 * tag recorded in VERSION. HTD_REF overrides both.
 */
export function resolveRef(repo: string): string {
	const explicit = process.env.HTD_REF?.trim();
	if (explicit) return explicit;
	if (existsSync(resolve(repo, ".git"))) {
		try {
			const head = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], {
				encoding: "utf8",
				stdio: ["ignore", "pipe", "ignore"],
			}).trim();
			if (head) return head;
		} catch {
			// fall through to VERSION
		}
	}
	const version = readFileSync(resolve(repo, "VERSION"), "utf8").trim();
	if (!version) throw new Error(`${resolve(repo, "VERSION")} is empty`);
	return version;
}

export function isSha(ref: string): boolean {
	return /^[0-9a-f]{40}$/.test(ref);
}

/** A command string for the sprite shell; `dir` is a shell path expression
 *  such as `$HOME/repo`, double-quoted at every use. */
export function cloneCommand(
	ref: string,
	repoUrl: string,
	dir = "$HOME/repo",
): string {
	const target = `"${dir}"`;
	if (isSha(ref)) {
		return [
			`rm -rf ${target}`,
			`mkdir -p ${target}`,
			`cd ${target}`,
			"git init -q",
			`git remote add origin ${q(repoUrl)}`,
			`git fetch -q --depth 1 origin ${q(ref)}`,
			"git checkout -q FETCH_HEAD",
		].join(" && ");
	}
	return `rm -rf ${target} && mkdir -p "$(dirname ${target})" && git clone -q --depth 1 --branch ${q(ref)} ${q(repoUrl)} ${target}`;
}
