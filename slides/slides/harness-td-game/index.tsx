import type { Page, SlideMeta } from '@open-slide/core';
import Premise from './pages/01-premise';
import Health from './pages/02-health';
import Enemies from './pages/03-enemies';
import Waves from './pages/04-waves';
import Modules from './pages/05-modules';
import Programs from './pages/06-programs';
import Economy from './pages/07-economy';
import Rolls from './pages/08-rolls';
import Scorecard from './pages/09-scorecard';
import States from './pages/10-states';
import Limits from './pages/11-limits';
import Open from './pages/12-open';
import { design } from './theme';

export { design };

export const meta: SlideMeta = {
  title: 'harness-td — game sketchbook',
  createdAt: '2026-11-26T07:12:16.002Z',
};

export default [
  Premise,
  Health,
  Enemies,
  Waves,
  Modules,
  Programs,
  Economy,
  Rolls,
  Scorecard,
  States,
  Limits,
  Open,
] satisfies Page[];
