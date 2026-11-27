import type { Page, SlideMeta } from '@open-slide/core';
import Appliance from './pages/03-appliance';
import Cover from './pages/01-cover';
import Degraded from './pages/12-degraded';
import Editor from './pages/08-editor';
import Grammar from './pages/05-grammar';
import Inventory from './pages/13-inventory';
import Lifecycle from './pages/09-lifecycle';
import Open from './pages/14-open';
import Oracle from './pages/11-oracle';
import Override from './pages/07-override';
import Premise from './pages/02-premise';
import Rows from './pages/06-rows';
import Spectate from './pages/04-spectate';
import Waves from './pages/10-waves';
import { design } from './theme';

export { design };

export const meta: SlideMeta = {
  title: 'harness-td — design sketchbook',
  createdAt: '2026-11-26T07:12:16.002Z',
};

export default [
  Cover,
  Premise,
  Appliance,
  Spectate,
  Grammar,
  Rows,
  Override,
  Editor,
  Lifecycle,
  Waves,
  Oracle,
  Degraded,
  Inventory,
  Open,
] satisfies Page[];
