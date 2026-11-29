import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const CODE_RE = /^[a-z]+(-[a-z]+){2}$/;
export const LEGACY_RE = /^[0-9a-f]{16}$/;

export function readWords(hostDir: string): string[] {
	const path = resolve(hostDir, "words.txt");
	const words = readFileSync(path, "utf8")
		.split("\n")
		.map((line) => line.trim())
		.filter(
			(line) =>
				line.length > 0 && !line.startsWith("#") && /^[a-z]+$/.test(line),
		);
	if (words.length < 3) throw new Error(`${path} does not hold three words`);
	return words;
}

export function makeCode(hostDir: string): string {
	const words = readWords(hostDir);
	const picked = new Set<string>();
	while (picked.size < 3) picked.add(words[randomInt(words.length)]!);
	return [...picked].join("-");
}

export function codeOk(code: string): boolean {
	return CODE_RE.test(code) || LEGACY_RE.test(code);
}
