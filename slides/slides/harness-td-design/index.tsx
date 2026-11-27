import type { Page, SlideMeta } from '@open-slide/core';
import Cover from './pages/01-cover';
import Legend from './pages/02-legend';
import Premise from './pages/03-premise';
import Arrive from './pages/04-arrive';
import UnderLoad from './pages/05-under-load';
import Leak from './pages/06-leak';
import Gate from './pages/07-gate';
import Author from './pages/08-author';
import Push from './pages/09-push';
import TwoPrograms from './pages/10-two-programs';
import World from './pages/11-world';
import Ladder from './pages/12-ladder';
import Return from './pages/13-return';
import Honest from './pages/14-honest';
import Inventory from './pages/15-inventory';
import Open from './pages/16-open';
import { design } from './theme';

export { design };

export const meta: SlideMeta = {
  title: 'harness-td — design sketchbook',
  createdAt: '2026-11-26T07:12:16.002Z',
};

export default [
  Cover,
  Legend,
  Premise,
  Arrive,
  UnderLoad,
  Leak,
  Gate,
  Author,
  Push,
  TwoPrograms,
  World,
  Ladder,
  Return,
  Honest,
  Inventory,
  Open,
] satisfies Page[];
