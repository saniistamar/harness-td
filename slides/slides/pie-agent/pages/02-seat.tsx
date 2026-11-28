import type { Page } from '@open-slide/core';
import Frame from '../../harness-td-pie/components/Frame';
import Head from '../../harness-td-pie/components/Head';
import Margin from '../../harness-td-pie/components/Margin';
import Spread from '../../harness-td-pie/components/Spread';
import Footer from '../components/Footer';
import SeatDiagram from '../components/SeatDiagram';
import { base } from '../theme';

const Seat: Page = () => (
	<div style={base}>
		<Head
			kicker='01 · THE SEAT'
			title='three parties, one counter'
			lede='The human keeps the harness and speaks; the agent reads and acts; the world runs. The seat is the only place the human touches the game — and it touches nothing directly.'
		/>
		<Spread frame={<Frame tag='THE SEAT 01 — A SECTION'><SeatDiagram /></Frame>}>
			<Margin kind='■ true today'>
				The world is a SpacetimeDB module behind the frontman's allowlist. No reducer reads the sender; the
				world keys on the database identity. The browser watches and never writes.
			</Margin>
			<Margin kind='□ proposed · the seat'>
				The human's two writes are words and harness files. The agent's only door is a shell running htdctl;
				there are no tool bindings and no privileged channel.
			</Margin>
			<Margin kind='□ proposed · the wall'>
				The game cannot tell which harness plays. The same binary, the same text, the same codes — for pi,
				for Claude Code, for a script.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Seat;
