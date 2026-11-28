import type { Page, SlideMeta } from '@open-slide/core';
import Cover from './pages/01-cover';
import Seat from './pages/02-seat';
import BoardRead from './pages/03-board';
import StampPage from './pages/04-stamp';
import Hand from './pages/05-hand';
import Loop from './pages/06-loop';
import Harness from './pages/07-harness';
import Door from './pages/08-door';
import Watch from './pages/09-watch';
import { design } from './theme';

export { design };

export const meta: SlideMeta = {
	title: 'harness-td — pie agent',
	createdAt: '2026-11-28T08:00:00.000Z',
};

export default [Cover, Seat, BoardRead, StampPage, Hand, Loop, Harness, Door, Watch] satisfies Page[];
