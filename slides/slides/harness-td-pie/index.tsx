import type { Page, SlideMeta } from '@open-slide/core';
import Cover from './pages/01-cover';
import Palette from './pages/02-palette';
import PieDetail from './pages/03-pie';
import Symbols from './pages/04-symbols';
import BoardScreen from './pages/05-board';
import Inspector from './pages/06-inspector';
import Journal from './pages/07-journal';
import TechTreeScreen from './pages/08-tech-tree';
import ArenaShowcase from './pages/09-arena-showcase';
import CanvasShowcase from './pages/10-canvas-showcase';
import States from './pages/11-states';
import Rules from './pages/12-rules';
import Limits from './pages/13-limits';
import Open from './pages/14-open';
import { design } from './theme';

export { design };

export const meta: SlideMeta = {
	title: 'harness-td — design system',
	createdAt: '2026-11-27T01:28:44.000Z',
};

export default [
	Cover,
	Palette,
	PieDetail,
	Symbols,
	BoardScreen,
	Inspector,
	Journal,
	TechTreeScreen,
	ArenaShowcase,
	CanvasShowcase,
	States,
	Rules,
	Limits,
	Open,
] satisfies Page[];
