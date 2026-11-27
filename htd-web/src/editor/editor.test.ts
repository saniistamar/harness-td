import { describe, expect, it } from "vitest";
import { Editor } from "./editor";

const mount = (): { root: HTMLElement; editor: Editor } => {
	const root = document.createElement("div");
	document.body.append(root);
	return { root, editor: new Editor(root) };
};

describe("Editor clear states", () => {
	it("keeps the seeded start node when the next palette add lands", () => {
		const { root, editor } = mount();
		editor.clearGraph();
		editor.addNode("flow.rotate");
		const program = editor.getProgram();
		expect(program.nodes.map((node) => node.id)).toEqual(["n1", "n2"]);
		expect(program.nodes[0]?.type).toBe("flow.start");
		root.remove();
	});
});
