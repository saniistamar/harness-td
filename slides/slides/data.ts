// The data home, assembled into the artifact shape the decks read
// (019 D7). The files under data/game are the only source; this module
// adds no data of its own — a drift is the schema gate's, not the decks'.
import economy from '../../data/game/economy.json';
import enemies from '../../data/game/enemies.json';
import manifest from '../../data/game/manifest.json';
import nodes from '../../data/game/nodes.json';
import scorecard from '../../data/game/scorecard.json';
import squads from '../../data/game/squads.json';
import techTree from '../../data/game/tech-tree.json';
import waves from '../../data/game/waves.json';
import weapons from '../../data/game/weapons.json';

export const content = {
	version: manifest.version,
	energyCapBase: manifest.energyCapBase,
	moduleCapBase: manifest.moduleCapBase,
	enemies,
	squads,
	weapons,
	techTree,
	waves,
	economy,
	nodes,
	scorecard,
} as const;
