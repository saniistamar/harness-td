#!/usr/bin/env node
// The daemon's process entry (024 D9): one per origin, spawned by any verb.

import { Effect } from "effect";
import { runDaemon } from "./daemon.js";
import { statePaths } from "./memory.js";
import { resolveOrigin } from "./origin.js";

const origin = resolveOrigin(process.env, {});
const paths = statePaths(origin, process.env);

Effect.runPromise(Effect.tryPromise(() => runDaemon(origin, paths))).catch(
	(error: unknown) => {
		process.stderr.write(
			`${error instanceof Error ? error.message : String(error)}\n`,
		);
		process.exit(1);
	},
);
