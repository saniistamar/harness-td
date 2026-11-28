// The product's arena binding: the shared arena lib's mount factory bound to
// the shell's created-once game database and message union. The lib imports
// neither; only this glue does. The arena is read-only: a click picks the
// nearest Tower or enemy for the viewer and the inspector (027 R7); a click
// on nothing leaves the selection alone.

import { Message } from "../message";
import { borrowGameDb } from "../shell/db";
import { arenaMount } from "./mount";

export const ArenaMount = arenaMount("arena", "stage", {
	borrow: borrowGameDb,
	pickedTower: Message.SelectedTower,
	pickedEnemy: Message.SelectedEnemy,
	died: Message.ProcessDied,
});
