import type { Page, SlideMeta } from '@open-slide/core';
import Cover from './pages/01-cover';
import Palette from './pages/02-palette';
import PieDetail from './pages/03-pie';
import Symbols from './pages/04-symbols';
import BoardScreen from './pages/05-board';
import EditorScreen from './pages/06-editor';
import States from './pages/07-states';
import Rules from './pages/08-rules';
import Limits from './pages/09-limits';
import Open from './pages/10-open';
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
  EditorScreen,
  States,
  Rules,
  Limits,
  Open,
] satisfies Page[];
