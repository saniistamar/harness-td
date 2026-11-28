import type { Page } from '@open-slide/core';
import AgentLoop from '../components/AgentLoop';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { base } from '../theme';

const Player: Page = () => (
	<div style={base}>
		<Head
			kicker="12 · the player"
			title="the agent is a player"
			lede="It calls public queries and public actions. The world is constructed unaware of it: no transcript, no prompt access, no privileged path."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 12 — THE PLAYER SURFACE">
					<AgentLoop />
				</Frame>
			}
		>
			<Margin kind="rule">
				The API is a player surface, not an agent integration. Queries expose the same public state the
				browser reads. Actions are public actions the server authorizes; any identity on the public
				door may act through it.
			</Margin>
			<Margin kind="rule">
				The agent writes programs, places, removes, buys and posts through the same public door.
				Refusals are structured and leave the prior state intact.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Player;
