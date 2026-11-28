// The product's arena binding: the shared arena lib's mount factory bound to
// the shell's created-once game database and message union. The lib imports
// neither; only this glue does. The arena is read-only: a ring click while
// nothing is armed is a no-op.

import { Message } from "../message";
import { borrowGameDb } from "../shell/db";
import { arenaMount } from "./mount";

export const ArenaMount = arenaMount("arena", "stage", {
	borrow: borrowGameDb,
	clicked: Message.ClickedRing,
	died: Message.ProcessDied,
});
