// The stubbed 2D context (008 P8.5, the pattern of foldkit's own canvas
// tests): every draw call the painter makes lands in `calls` in order,
// every property assignment is captured against the call index, so the
// tests assert the paint order and the carried encoding without a real
// canvas. Nothing here renders.

export interface StubCall {
	readonly op: string;
	readonly args: ReadonlyArray<unknown>;
	/** The property snapshot taken just before the call ran. */
	readonly state: Readonly<{
		fillStyle: unknown;
		strokeStyle: unknown;
		lineWidth: unknown;
		globalAlpha: unknown;
		globalCompositeOperation: unknown;
		lineCap: unknown;
	}>;
}

export interface StubContext extends CanvasRenderingContext2D {
	readonly calls: StubCall[];
	/** Property sets recorded as pseudo-calls, `set:<name>` operations. */
	readonly sets: Array<{ name: string; value: unknown }>;
}

/** A 2D context recording every call and property set. `beforeOp` runs
 *  before each op — a test seam that throws to kill the painter mid-frame. */
export const stubContext = (
	options: { beforeOp?: (op: string) => void } = {},
): StubContext => {
	const calls: StubCall[] = [];
	const sets: Array<{ name: string; value: unknown }> = [];
	const state = {
		fillStyle: "" as unknown,
		strokeStyle: "" as unknown,
		lineWidth: 1 as unknown,
		globalAlpha: 1 as unknown,
		globalCompositeOperation: "source-over" as unknown,
		lineCap: "butt" as unknown,
	};
	const snapshot = (): StubCall["state"] => ({
		fillStyle: state.fillStyle,
		strokeStyle: state.strokeStyle,
		lineWidth: state.lineWidth,
		globalAlpha: state.globalAlpha,
		globalCompositeOperation: state.globalCompositeOperation,
		lineCap: state.lineCap,
	});
	const op =
		(name: string) =>
		(...args: unknown[]): void => {
			options.beforeOp?.(name);
			calls.push({ op: name, args, state: snapshot() });
		};
	const ctx = {
		calls,
		sets,
		canvas: { width: 300, height: 150, clientWidth: 300, clientHeight: 150 },
		save: op("save"),
		restore: op("restore"),
		translate: op("translate"),
		rotate: op("rotate"),
		setTransform: op("setTransform"),
		fillRect: op("fillRect"),
		clearRect: op("clearRect"),
		strokeRect: op("strokeRect"),
		beginPath: op("beginPath"),
		closePath: op("closePath"),
		moveTo: op("moveTo"),
		lineTo: op("lineTo"),
		arc: op("arc"),
		arcTo: op("arcTo"),
		ellipse: op("ellipse"),
		rect: op("rect"),
		fill: op("fill"),
		stroke: op("stroke"),
		clip: op("clip"),
		fillText: op("fillText"),
		strokeText: op("strokeText"),
		measureText: () => ({
			width: 10,
			actualBoundingBoxAscent: 0,
			actualBoundingBoxDescent: 0,
		}),
		createLinearGradient: op("createLinearGradient"),
		createRadialGradient: op("createRadialGradient"),
		createPattern: op("createPattern"),
		drawImage: op("drawImage"),
		putImageData: op("putImageData"),
		getImageData: op("getImageData"),
		setLineDash: op("setLineDash"),
		getLineDash: () => [],
		isPointInPath: () => false,
	} as Record<string, unknown>;
	for (const name of [
		"fillStyle",
		"strokeStyle",
		"lineWidth",
		"globalAlpha",
		"globalCompositeOperation",
		"lineCap",
		"lineJoin",
		"lineDashOffset",
		"miterLimit",
		"shadowBlur",
		"font",
		"textAlign",
		"direction",
		"filter",
	]) {
		Object.defineProperty(ctx, name, {
			get: () => state[name as keyof typeof state],
			set: (value: unknown) => {
				(state as Record<string, unknown>)[name] = value;
				sets.push({ name, value });
			},
			configurable: true,
		});
	}
	return ctx as unknown as StubContext;
};

/** The ops between two indices (exclusive of `to`). */
export const opsBetween = (
	ctx: StubContext,
	from: number,
	to: number,
): StubCall[] => ctx.calls.slice(from + 1, to);

/** Index of the first call with the op, or -1. */
export const indexOfOp = (ctx: StubContext, op: string): number =>
	ctx.calls.findIndex((call) => call.op === op);
