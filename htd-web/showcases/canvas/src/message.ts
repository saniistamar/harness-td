// The canvas showcase's one message union (018 P8.2): a static gallery —
// the only message reports the read-only mounts' completion. There is no
// draft, no library, no push, and no arena anywhere in this app.

import { Schema } from "effect";
import { defineMessageUnion } from "foldkit/message";

export const Message = defineMessageUnion({
	CompletedCanvas: { crop: Schema.String },
	CanvasDied: { reason: Schema.String },
});
export type Message = typeof Message.Type;
