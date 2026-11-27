import type { Page, SlideMeta } from '@open-slide/core';
import Premise from './pages/01-premise';
import Health from './pages/02-health';
import Enemies from './pages/03-enemies';
import Squads from './pages/04-squads';
import Waves from './pages/05-waves';
import WaveAI from './pages/06-wave-ai';
import Modules from './pages/07-modules';
import Programs from './pages/08-programs';
import Weapons from './pages/09-weapons';
import Upgrades from './pages/10-upgrades';
import Economy from './pages/11-economy';
import Player from './pages/12-player';
import Journal from './pages/13-journal';
import Scorecard from './pages/14-scorecard';
import Limits from './pages/15-limits';
import Open from './pages/16-open';
import { design } from './theme';

export { design };

export const meta: SlideMeta = {
	title: 'harness-td — game design document',
	createdAt: '2026-11-26T07:12:16.002Z',
};

export default [
	Premise,
	Health,
	Enemies,
	Squads,
	Waves,
	WaveAI,
	Modules,
	Programs,
	Weapons,
	Upgrades,
	Economy,
	Player,
	Journal,
	Scorecard,
	Limits,
	Open,
] satisfies Page[];
