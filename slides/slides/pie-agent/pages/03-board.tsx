import type { Page } from '@open-slide/core';
import Frame from '../../harness-td-pie/components/Frame';
import Head from '../../harness-td-pie/components/Head';
import Margin from '../../harness-td-pie/components/Margin';
import Spread from '../../harness-td-pie/components/Spread';
import { Arena, Readout } from '../components/BoardText';
import Footer from '../components/Footer';
import Terminal from '../components/Terminal';
import { base } from '../theme';

const BoardRead: Page = () => (
	<div style={base}>
		<Head
			kicker='02 · THE READ'
			title='the board arrives as text'
			lede='One command prints the world: the arena as characters, the counters, the roster, and the age of the read. The agent reads the same surface the human does.'
		/>
		<Spread
			frame={
				<Frame tag='THE READ 02 — STATE --BOARD'>
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 22, display: 'flex' }}>
						<Terminal command='htdctl state --board' tick='6720' clock='05:36' age='180 ms' style={{ width: 1000, margin: '0 auto' }}>
							<div style={{ display: 'flex', gap: 24, flex: 1, minHeight: 0 }}>
								<Arena />
								<Readout />
							</div>
						</Terminal>
					</div>
				</Frame>
			}
		>
			<Margin kind='■ true today'>
				The wave, the budget, the slots, the stopwatch, the seven counters, the roster and the journal are
				public rows. The arena is the same world the browser draws, at the same 20 Hz.
			</Margin>
			<Margin kind='□ proposed · the board'>
				The arena is printed as characters: the tower at the centre, the keepout where modules stand, the spawn
				rim, three arrivals at their bearings, and the approach track. The glyphs are the terminal's shapes.
			</Margin>
			<Margin kind='□ proposed · the stamp'>
				Every output ends with the same three numbers — the world tick, the run's stopwatch, the age of the
				read. A board without its age is a board from an unknown time.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default BoardRead;
