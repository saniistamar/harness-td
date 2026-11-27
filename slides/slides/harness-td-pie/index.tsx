import type { Page, SlideMeta } from '@open-slide/core';
import Cover from './pages/01-cover';
import Palette from './pages/02-palette';
import PieDetail from './pages/03-pie';
import Symbols from './pages/04-symbols';
import BoardScreen from './pages/05-board';
import InspectorScreen from './pages/06-inspector';
import JournalScreen from './pages/07-journal';
import States from './pages/08-states';
import Rules from './pages/09-rules';
import Limits from './pages/10-limits';
import Open from './pages/11-open';
import { design } from './theme';

export { design };

export const meta: SlideMeta = {
  title: 'harness-td — pie',
  createdAt: '2026-11-27T01:28:44.000Z',
};

export default [
  Cover,
  Palette,
  PieDetail,
  Symbols,
  BoardScreen,
  InspectorScreen,
  JournalScreen,
  States,
  Rules,
  Limits,
  Open,
] satisfies Page[];
