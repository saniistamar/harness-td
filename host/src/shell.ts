import { spawn } from "node:child_process";

/** Quote one value for a POSIX shell command string. */
export function q(value: string): string {
	return `'${value.replace(/'/g, "'\\''")}'`;
}

export interface RunOptions {
	readonly inherit?: boolean;
	readonly cwd?: string;
}

export function run(
	cmd: string,
	args: ReadonlyArray<string>,
	opts: RunOptions = {},
): Promise<string> {
	const { promise, resolve, reject } = Promise.withResolvers<string>();
	const child = spawn(cmd, args, {
		cwd: opts.cwd,
		stdio: opts.inherit ? "inherit" : ["ignore", "pipe", "pipe"],
	});
	if (opts.inherit) {
		child.on("error", reject);
		child.on("exit", (code, signal) => {
			if (code === 0) resolve("");
			else
				reject(new Error(`${cmd} ${args.join(" ")} exited ${code ?? signal}`));
		});
		return promise;
	}
	let out = "";
	let err = "";
	child.stdout?.on("data", (chunk: Buffer) => {
		out += chunk.toString();
	});
	child.stderr?.on("data", (chunk: Buffer) => {
		err += chunk.toString();
	});
	child.on("error", reject);
	child.on("exit", (code, signal) => {
		if (code === 0) resolve(out);
		else
			reject(
				new Error(
					(err || out).trim() ||
						`${cmd} ${args.join(" ")} exited ${code ?? signal}`,
				),
			);
	});
	return promise;
}
