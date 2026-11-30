// The product's arena binding: the shared arena lib's mount factory bound to
// the shell's created-once game database and message union. The lib imports
// neither; only this glue does. The arena is read-only: a click picks the
// nearest Tower or enemy for the viewer and the inspector (027 R7); a click
// on nothing leaves the selection alone.

import { soundSeam } from "../audio/binding";
import { borrowAudio } from "../audio/service";
import { Message } from "../message";
import { borrowGameDb } from "../shell/db";
import { arenaMount } from "./mount";
import { towerCameraMount } from "./tower-cam";

export const ArenaMount = arenaMount("arena", "stage", {
	borrow: borrowGameDb,
	pickedTower: Message.SelectedTower,
	pickedEnemy: Message.SelectedEnemy,
	died: Message.ProcessDied,
	sound: soundSeam(),
	fire: (sound) =>
		borrowAudio().play(
			sound === "bright" ? "tower.fire.bright" : "tower.fire.heavy",
			{ gain: 0.55 },
		),
});

/** The Modules screen's zoomed Tower camera (027 D12): the same lib over
 *  the camera viewport — realtime, centred on the selected Tower. */
export const TowerCameraMount = towerCameraMount("tower-cam", {
	borrow: borrowGameDb,
	died: Message.ProcessDied,
});
