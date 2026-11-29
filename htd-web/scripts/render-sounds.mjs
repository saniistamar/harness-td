// The WAV previews: the page's own sounds, rendered to files so a listener
// can judge them without a running game. The same kit renders the live
// AudioBuffer, so a preview and the game carry the same sound.
//
// The script imports the TypeScript source directly — Node strips the
// types on the way in, and the kit imports nothing of its own.
//
// Usage (from htd-web):
//   node scripts/render-sounds.mjs [outDir]
//
// The files land in htd-web/previews/ by default: one WAV per cue, named
// after it.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { CUES } from "../src/audio/synth.ts";

const here = dirname(fileURLToPath(import.meta.url));
// htd-web/scripts → htd-web; the previews land beside the app, out of the
// source tree and out of git.
const OUT_DIR = resolve(
	here,
	process.argv[2] ? process.argv[2] : "../previews",
);

/** The preview rate: the rate every player reads without resampling. */
const RATE = 44100;

/** A RIFF/WAVE file: a 16-bit PCM mono stream with its header. */
const wav = (samples, sampleRate) => {
	const bytes = Buffer.alloc(44 + samples.length * 2);
	bytes.write("RIFF", 0, "ascii");
	bytes.writeUInt32LE(36 + samples.length * 2, 4);
	bytes.write("WAVE", 8, "ascii");
	bytes.write("fmt ", 12, "ascii");
	bytes.writeUInt32LE(16, 16);
	bytes.writeUInt16LE(1, 20); // PCM
	bytes.writeUInt16LE(1, 22); // mono
	bytes.writeUInt32LE(sampleRate, 24);
	bytes.writeUInt32LE(sampleRate * 2, 28); // byte rate
	bytes.writeUInt16LE(2, 32); // block align
	bytes.writeUInt16LE(16, 34); // bits
	bytes.write("data", 36, "ascii");
	bytes.writeUInt32LE(samples.length * 2, 40);
	for (let i = 0; i < samples.length; i += 1) {
		const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
		bytes.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
	}
	return bytes;
};

mkdirSync(OUT_DIR, { recursive: true });
for (const [cue, sound] of Object.entries(CUES)) {
	const samples = sound.render(RATE);
	const file = resolve(OUT_DIR, `${cue}.wav`);
	writeFileSync(file, wav(samples, RATE));
	let peak = 0;
	for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
	console.log(
		`${cue}.wav  ${sound.durationMs}ms  peak ${peak.toFixed(3)}  ${file}`,
	);
}
