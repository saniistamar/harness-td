// App wiring: editor panel left (≤1/3 width), field right. The world lives
// in the WorldStore (rows only); the editor pushes programs through the
// public API; refusals render with their codes; the resume beat fades the
// field back in on (re)subscribe — never a mid-frame snap.
//
// P5 fix pass: honest push states (W4), idle-select clears (W2), loadProgram
// failures surface (W3), application-mode effect gating (W8), the event
// grammar — wave banner, shield debut, loss flash, pushed ✓ (W10), the HUD
// measurement surface (W14), click-to-place (W12), and the boot framing
// line (W15).

import { Editor } from "./editor/editor";
import { EXAMPLES } from "./editor/programs";
import { NODE_TYPES } from "./editor/registry";
import { validate } from "./editor/validate";
import type { DbConnection } from "./module_bindings";
import type {
	Beam,
	Enemy,
	Module,
	Projectile,
	WaveState,
	World,
} from "./module_bindings/types";
import type { Api, ClientHooks } from "./net/client";
import { api, connect } from "./net/client";
import { parseRefusals, refusalToIssue } from "./net/refusals";
import { drawField } from "./render/field";
import { Board, sampleHighlight } from "./render/hud";
import { Library } from "./state/library";
import { Viewport, WorldStore } from "./state/world-store";
import { ARENA, MOTION } from "./tokens";
import "./style.css";

export function bootApp(root: HTMLElement): void {
	root.innerHTML = `
    <main class="rig" id="rig">
      <section class="stage">
        <div class="stage-frame" id="field-wrap">
          <canvas id="field"></canvas>
          <div class="resume-veil" id="resume-veil"><span>reconnecting — the board holds</span></div>
          <div class="boot-intro" id="boot-intro">the tower holds the line while the world runs — <b>rewrite its modules to survive</b></div>
          <div class="toast-anchor" id="toast-anchor"></div>
        </div>
      </section>
      <aside class="board" id="hud" aria-label="world announcements"></aside>
      <aside class="override" id="editor-panel" aria-label="play mode — manual override">
        <div class="palette" id="palette"></div>
        <div class="editor-area-host" id="editor"></div>
        <div class="library" id="library"></div>
        <div class="controls" id="controls"></div>
      </aside>
    </main>`;

	const store = new WorldStore();
	const vp = new Viewport();
	const library = new Library();
	const veil = root.querySelector<HTMLElement>("#resume-veil")!;
	const intro = root.querySelector<HTMLElement>("#boot-intro")!;
	// W15: the one-line framing fades after its beat — the game keeps running.
	window.setTimeout(() => intro.classList.add("faded"), MOTION.introMs);

	const canvas = root.querySelector<HTMLCanvasElement>("#field")!;
	const fieldWrap = root.querySelector<HTMLElement>("#field-wrap")!;
	const ctx = canvas.getContext("2d")!;
	const hud = new Board(
		root.querySelector<HTMLElement>("#hud")!,
		root.querySelector<HTMLElement>("#toast-anchor")!,
		fieldWrap,
	);

	// The gate: play mode lifts the override drawer over the stage. Viewing
	// stays open; editing stays one deliberate step away (the auth mechanism
	// is an undecided product fact — the gate renders the affordance only).
	const rig = root.querySelector<HTMLElement>("#rig")!;
	const hudRoot = root.querySelector<HTMLElement>("#hud")!;
	const gate = document.createElement("button");
	gate.className = "board-gate";
	gate.type = "button";
	gate.setAttribute("aria-expanded", "false");
	gate.textContent = "play — manual override";
	const setGate = (open: boolean): void => {
		rig.classList.toggle("override-open", open);
		gate.classList.toggle("open", open);
		gate.setAttribute("aria-expanded", String(open));
		gate.textContent = open ? "close override" : "play — manual override";
	};
	gate.addEventListener("click", () =>
		setGate(!rig.classList.contains("override-open")),
	);
	window.addEventListener("keydown", (ev) => {
		if (ev.key === "Escape" && rig.classList.contains("override-open"))
			setGate(false);
	});
	hudRoot.append(gate);

	// ---- connection ----

	// The conn chip carries three lines of state: connection (SDK lifecycle),
	// the selected-module label (live row), and transport push failures (W4).
	let connLine = "connecting…";
	let connectedIdentity: string | null = null;
	const connStateLine = () =>
		connectedIdentity
			? `connected ${connectedIdentity.slice(0, 10)}…`
			: "connected";
	let moduleLine = "";
	let clientApi: Api | null = null;
	let selectedModuleId: number | null = null;
	const renderConn = () => {
		const m =
			selectedModuleId !== null ? store.modules.get(selectedModuleId) : null;
		moduleLine = m
			? `module ${m.row.id}${m.row.programJson ? "" : " (idle)"} · ${m.row.pendingJson ? "swap staged" : m.row.programJson ? "program live" : "no program"}`
			: "";
		hud.setConnection(
			moduleLine ? `${moduleLine} · ${connLine}` : connLine,
			connLine.startsWith("connected"),
		);
		// The roster rides the same recompute path: one row per module, its
		// program state — a staged swap outranks a live program, an idle
		// module announces itself.
		hud.setRoster(
			[...store.modules.values()]
				.map((mv) => ({
					id: mv.row.id,
					state: mv.row.pendingJson
						? ("staged" as const)
						: mv.row.programJson
							? ("live" as const)
							: ("idle" as const),
				}))
				.sort((a, b) => a.id - b.id),
		);
	};

	// ---- W10 event grammar state ----

	let seenWave = 0;
	let seenRestarts = 0;
	let shieldDebuted = false;

	const onWorldRow = (w: World) => {
		store.setWorld(w);
		if (seenWave !== 0 && w.wave !== seenWave) hud.showBanner(`wave ${w.wave}`);
		const restarts = Number(w.restarts);
		if (seenRestarts !== 0 && restarts > seenRestarts) {
			hud.flashLoss();
			hud.showBanner("wave lost — the tower rebuilds", `restarts: ${restarts}`);
		}
		seenWave = w.wave;
		seenRestarts = restarts;
	};

	const hooks: ClientHooks = {
		onConnected: (identityHex) => {
			connectedIdentity = identityHex;
			connLine = `connected ${identityHex.slice(0, 10)}…`;
			renderConn();
		},
		onDisconnected: (reason) => {
			connLine = `offline — ${reason}`;
			store.setLive(false); // W8: the resumed batch applies silently
			renderConn();
			veil.classList.add("show");
		},
		onApplied: () => {
			// Resume beat: fade back in over the fresh rows, never mid-frame snap.
			veil.classList.remove("show");
			store.setLive(true); // W8: live-tick effects resume here
		},
		onSubscriptionError: (ctx) => {
			const message =
				ctx.event instanceof Error ? ctx.event.message : "subscription error";
			connLine = `subscription error — ${message}`;
			store.setLive(false);
			renderConn();
		},
		onWorld: onWorldRow,
		onWaveState: (ws: WaveState) => {
			store.setWaveState(ws);
			// The roll: the wave's boundary announcement, straight off the
			// row's modifier — the board narrates what the world rolled.
			const tag = (ws.modifier?.event as { tag?: string } | undefined)?.tag;
			hud.setModifier(tag ?? null);
		},
		onModuleUpserted: (m: Module) => {
			const inserted = store.moduleUpserted(m);
			if (inserted) {
				// A fresh module (boot, placement, post-reset) takes the editor when
				// the current selection is gone; per-tick updates never reload it.
				if (selectedModuleId === null || !store.modules.has(selectedModuleId))
					selectModule(m.id);
				syncModuleSelect();
			}
			renderConn(); // W11: the label recomputes on program-row changes
		},
		onModuleDeleted: (m: Module) => {
			store.moduleDeleted(m);
			if (selectedModuleId === m.id) {
				selectedModuleId = null;
				// The SDK may deliver a reset batch inserts-first; whatever order,
				// a cleared selection adopts the lowest live module right here.
				const first = firstModuleId();
				if (first !== null) selectModule(first);
			}
			syncModuleSelect();
		},
		onEnemyUpserted: (e: Enemy) => {
			// W10: the archetype debut line — once per session, when the first
			// shield row appears.
			if (!shieldDebuted && e.kind === "shield") {
				shieldDebuted = true;
				hud.showBanner(
					"new archetype: shield",
					"beams splash off it — shells bite",
				);
			}
			store.enemyUpserted(e);
		},
		onEnemyDeleted: (e: Enemy) => store.enemyDeleted(e),
		onProjectileUpserted: (p: Projectile) => store.projectileUpserted(p),
		onProjectileDeleted: (p: Projectile) => store.projectileDeleted(p),
		onBeamInserted: (b: Beam) => store.beamInserted(b),
		onBeamDeleted: (b: Beam) => store.beamDeleted(b),
	};
	const conn: DbConnection = connect(hooks);
	clientApi = api(conn);

	// ---- editor ----

	const editorEl = root.querySelector<HTMLElement>("#editor")!;
	const editor = new Editor(editorEl);
	editor.clearGraph();
	editor.showStatus("idle");

	let pushTimer: number | undefined;
	editor.onChange = (p) => {
		const raw = JSON.stringify(p);
		const issues = validate(p, raw);
		if (issues.length) {
			editor.showStatus("issues", issues);
			return;
		}
		// Light debounce: the server is authority; edits settle before the push.
		// The editor holds the honest "pushing…" state until the server answers
		// — nothing flips to a calm state against a refused chip (W4).
		clearTimeout(pushTimer);
		pushTimer = window.setTimeout(
			() => void pushProgram(raw),
			MOTION.pushDebounceMs,
		);
	};

	/** W4: every push caller shares this handler. Validation refusals land in
	 *  the error surface with their codes; transport failures go to the conn
	 *  chip raw and render badge-less on the surface. Empty messages never
	 *  produce a calm state. */
	function surfacePushFailure(err: unknown): void {
		const raw =
			err instanceof Error ? err.message : String(err ?? "push failed");
		const refusals = parseRefusals(raw);
		const validation = refusals.filter((r) => r.validation);
		const transport = refusals.filter((r) => !r.validation);
		if (transport.length) {
			connLine = `push failed — ${transport.map((r) => r.text).join("; ")}`;
			renderConn();
		}
		if (validation.length || transport.length) {
			const issues = [
				...validation.map(refusalToIssue),
				...transport.map((r) => ({ code: "", message: r.text })),
			];
			editor.showStatus("issues", issues);
			hud.showRefusals(refusals);
		} else {
			editor.showStatus("issues", [{ code: "", message: "push failed" }]);
		}
	}

	async function pushProgram(raw: string): Promise<void> {
		// A stale selection (module removed by a server-side reset) falls back
		// to the lowest live module id.
		const selected =
			selectedModuleId !== null && store.modules.has(selectedModuleId)
				? selectedModuleId
				: null;
		const moduleId = selected ?? firstModuleId();
		if (!clientApi || moduleId === null) {
			editor.showStatus("issues", [
				{ code: "E_NO_MODULE", message: "no module to program yet" },
			]);
			return;
		}
		try {
			await clientApi.pushProgram(moduleId, raw);
			// W10: the confirmation persists — "pushed ✓" holds until the next edit.
			editor.showStatus("pushed");
			// A transport failure latched the conn line; a later success clears it.
			if (connLine.startsWith("push failed")) connLine = connStateLine();
		} catch (err) {
			surfacePushFailure(err);
		}
		renderConn();
	}

	// ---- palette (W13: tick-cost badges on the entries) ----

	const palette = root.querySelector<HTMLElement>("#palette")!;
	for (const group of ["flow", "value"] as const) {
		const h = document.createElement("h3");
		h.textContent = group;
		palette.append(h);
		for (const t of NODE_TYPES.filter((t) => t.group === group)) {
			const b = document.createElement("button");
			b.append(document.createTextNode(t.label));
			const cost = document.createElement("span");
			cost.className = "cost";
			cost.textContent = t.ticks !== undefined ? `${t.ticks}t` : "~";
			b.append(cost);
			b.addEventListener("click", () => editor.addNode(t.key));
			palette.append(b);
		}
	}

	// ---- module select (W2/W3/W11) ----

	const controls = root.querySelector<HTMLElement>("#controls")!;
	const moduleSelect = document.createElement("select");
	moduleSelect.id = "module-select";
	moduleSelect.addEventListener("change", () =>
		selectModule(parseInt(moduleSelect.value, 10)),
	);
	controls.append(moduleSelect);

	function firstModuleId(): number | null {
		const ids = [...store.modules.keys()].sort((a, b) => a - b);
		return ids.length ? ids[0] : null;
	}

	function selectModule(id: number): void {
		selectedModuleId = id;
		const m = store.modules.get(id);
		if (!m?.row.programJson) {
			// W2: an idle module shows the clear state — never the previous
			// module's graph, never a stale program waiting to push.
			editor.clearGraph();
			editor.showStatus("idle");
			renderConn();
			return;
		}
		try {
			const parsed = JSON.parse(m.row.programJson);
			if (!editor.loadProgram(parsed, true)) throw new Error("shape mismatch"); // W3: honored, not ignored
			editor.showStatus("pushed"); // the server already runs it
		} catch {
			// W3: a version/shape mismatch clears the canvas and surfaces — no
			// other module's name rides over a stale graph.
			editor.clearGraph();
			editor.showStatus("issues", [
				{
					code: "E_MALFORMED",
					message: `module ${id}'s program is unreadable — cleared`,
				},
			]);
			hud.showRefusals([
				{
					code: "E_MALFORMED",
					text: `module ${id}'s program is unreadable — cleared`,
					validation: true,
				},
			]);
		}
		renderConn();
	}

	function syncModuleSelect(): void {
		const ids = [...store.modules.keys()].sort((a, b) => a - b);
		const current = selectedModuleId;
		moduleSelect.textContent = "";
		for (const id of ids) {
			const opt = document.createElement("option");
			opt.value = String(id);
			opt.textContent = `module ${id}${store.modules.get(id)?.row.programJson ? "" : " (idle)"}`;
			moduleSelect.append(opt);
		}
		if (current !== null && ids.includes(current))
			moduleSelect.value = String(current);
		else if (ids.length) moduleSelect.value = String(ids[0]);
	}

	// ---- controls ----

	const button = (label: string, fn: () => void): HTMLButtonElement => {
		const b = document.createElement("button");
		b.textContent = label;
		b.addEventListener("click", fn);
		controls.append(b);
		return b;
	};

	const examples = document.createElement("select");
	examples.id = "examples-select";
	for (const name of Object.keys(EXAMPLES)) {
		const opt = document.createElement("option");
		opt.value = name;
		opt.textContent = `example: ${name}`;
		examples.append(opt);
	}
	examples.addEventListener("change", () => {
		editor.loadProgram(EXAMPLES[examples.value]);
		examples.selectedIndex = 0;
	});
	controls.append(examples);

	// W18: "clear" arms the red danger state — the push that commits the
	// disarm is the player's next edit, never the button itself.
	button("clear program", () => editor.loadClear());

	// W12: placement agency. The button arms the guide ring; a click on the
	// field places the module AT the click angle on the ring. "auto" keeps the
	// old random-angle behavior.
	let placing = false;
	const placeBtn = button("place at click", () => {
		placing = !placing;
		placeBtn.classList.toggle("placing", placing);
		placeHint.textContent = placing
			? "click the ring to place — click the button to cancel"
			: "";
	});
	const placeHint = document.createElement("span");
	placeHint.className = "place-hint";
	controls.append(placeHint);
	canvas.addEventListener("click", (ev) => {
		if (!placing) return;
		const r = canvas.getBoundingClientRect();
		const wx = vp.toWorldX(ev.clientX - r.left);
		const wy = vp.toWorldY(ev.clientY - r.top);
		const angle = Math.atan2(wy, wx);
		placing = false;
		placeBtn.classList.remove("placing");
		placeHint.textContent = "";
		const radius = ARENA.placeRing;
		void clientApi
			?.placeModule(Math.cos(angle) * radius, Math.sin(angle) * radius)
			.catch(surfacePushFailure);
	});
	button("place auto", () => {
		const angle = Math.random() * Math.PI * 2;
		void clientApi
			?.placeModule(
				Math.cos(angle) * ARENA.placeRing,
				Math.sin(angle) * ARENA.placeRing,
			)
			.catch(surfacePushFailure);
	});
	button("remove module", () => {
		const id = selectedModuleId ?? firstModuleId();
		if (id === null) return;
		void clientApi?.removeModule(id).catch(surfacePushFailure);
	});
	button("reset world", () => {
		void clientApi?.resetWorld().catch(surfacePushFailure);
	});

	const saveName = document.createElement("input");
	saveName.type = "text";
	saveName.placeholder = "program name";
	saveName.className = "lib-name";
	controls.append(saveName);
	button("save", () => {
		const name = saveName.value.trim();
		if (!name) return;
		library.save(name, editor.getProgram());
		renderLibrary();
	});

	const libraryEl = root.querySelector<HTMLElement>("#library")!;
	function renderLibrary(): void {
		libraryEl.textContent = "";
		for (const entry of library.list()) {
			const row = document.createElement("div");
			row.className = "library-row";
			const load = document.createElement("button");
			load.textContent = entry.name;
			load.title = `saved ${new Date(entry.savedAt).toLocaleTimeString()}`;
			load.addEventListener("click", () => {
				const res = library.load(entry.name);
				if (res.stale) {
					editor.showStatus("issues", [
						{
							code: "E_VERSION",
							message: `library program "${entry.name}" has a stale version — refusing to load`,
						},
					]);
				} else if (res.entry) {
					// W3: the boolean is honored — a bad shape clears and surfaces.
					if (!editor.loadProgram(res.entry.program)) {
						editor.clearGraph();
						editor.showStatus("issues", [
							{
								code: "E_MALFORMED",
								message: `library program "${entry.name}" has a bad shape — cleared`,
							},
						]);
					}
				}
			});
			const del = document.createElement("button");
			del.textContent = "×";
			del.className = "lib-delete";
			del.title = "delete";
			del.addEventListener("click", () => {
				library.remove(entry.name);
				renderLibrary();
			});
			row.append(load, del);
			libraryEl.append(row);
		}
	}
	renderLibrary();

	// ---- executing-node highlight: sampled ~5 Hz (D7) ----

	sampleHighlight(
		() => {
			const id = selectedModuleId ?? firstModuleId();
			const m = id !== null ? store.modules.get(id) : null;
			const node = m?.row.currentNode ?? "";
			return node || null;
		},
		(nodeId) => editor.setHighlight(nodeId),
	);

	// ---- the frame loop ----

	let lastHud = -Infinity;
	let lastPrune = -Infinity;
	const frame = (now: number) => {
		resizeCanvas();
		vp.fit(canvas.clientWidth, canvas.clientHeight);
		drawField(ctx, store, vp, now, { placing });
		if (now - lastPrune >= MOTION.tickMs) {
			lastPrune = now;
			store.prune(now);
		}
		if (now - lastHud >= MOTION.hudMs) {
			lastHud = now;
			hud.update(store.world, now);
			// W13: the move-charge preview mirrors world.rs move_cost(wave).
			const wave = store.world?.wave ?? 1;
			editor.setMoveCharge(1 + Math.floor((wave - 1) / 3));
		}
		requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);

	function resizeCanvas(): void {
		const dpr = window.devicePixelRatio || 1;
		const w = canvas.clientWidth;
		const h = canvas.clientHeight;
		if (
			canvas.width !== Math.round(w * dpr) ||
			canvas.height !== Math.round(h * dpr)
		) {
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		}
	}
}
