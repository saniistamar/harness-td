import type { Page, SlideMeta } from '@open-slide/core';
import Cover from './pages/01-cover';
import Schema from './pages/02-schema';
import Enemies from './pages/03-enemies';
import Squads from './pages/04-squads';
import Weapons from './pages/05-weapons';
import TechTree from './pages/06-tech-tree';
import WavesEconomy from './pages/07-waves-economy';
import Nodes from './pages/08-nodes';
import Scorecard from './pages/09-scorecard';
import Pacing from './pages/10-pacing';
import Invariants from './pages/11-invariants';
import Open from './pages/12-open';
import { design } from './theme';

export { design };

export const meta: SlideMeta = {
	title: 'the game data · generated review',
	createdAt: '2026-11-27',
};

export default [
	Cover,
	Schema,
	Enemies,
	Squads,
	Weapons,
	TechTree,
	WavesEconomy,
	Nodes,
	Scorecard,
	Pacing,
	Invariants,
	Open,
] satisfies Page[];
