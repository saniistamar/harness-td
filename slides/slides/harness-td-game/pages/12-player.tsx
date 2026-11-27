import type { Page } from '@open-slide/core';
import AgentLoop from '../components/AgentLoop';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, base, labelStyle, monoStyle } from '../theme';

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
			<Margin kind="rule" cite="harness-td/014 D8">
				<Claim kind="proposed" />
				The API is a player surface, not an agent integration. Queries expose the same public state the
				browser reads. Actions are the reducers the server already authorizes. Single-tenant today: any
				identity on the public door may act; owner keys are debt 2.
			</Margin>
			<Margin kind="source" cite="AGENTS.md § What this is; scripts/push-program.mjs">
				<Claim kind="settled" />
				A headless client already writes programs through the public API. The new actions — place,
				remove, buy, post — use the same door. Refusals are structured and leave the prior state intact.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Player;
