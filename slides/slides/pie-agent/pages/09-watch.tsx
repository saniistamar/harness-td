import type { Page } from '@open-slide/core';
import Board from '../../harness-td-pie/components/Board';
import Frame from '../../harness-td-pie/components/Frame';
import Head from '../../harness-td-pie/components/Head';
import Margin from '../../harness-td-pie/components/Margin';
import Pie from '../../harness-td-pie/components/Pie';
import Spread from '../../harness-td-pie/components/Spread';
import Footer from '../components/Footer';
import Stamp from '../components/Stamp';
import { C, MONO, base, labelStyle } from '../theme';

const Watch: Page = () => (
	<div style={base}>
		<Head
			kicker='08 · THE WATCH'
			title='two faces, one world'
			lede='The seat reads the world as text; the browser watches it as line art. Both subscribe to the same rows, and neither writes.'
		/>
		<Spread
			frame={
				<Frame tag='THE WATCH 08 — THE OTHER FACE'>
					<div style={{ height: '100%', boxSizing: 'border-box', padding: '18px 22px 16px', display: 'flex', flexDirection: 'column' }}>
						<div style={{ display: 'flex', gap: 20, flex: 1, minHeight: 0 }}>
							<div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
								<div style={{ flex: 1, minHeight: 0 }}>
									<Pie
										integrity={82}
										modules={[{ state: 'live' }, { state: 'staged', angle: -38 }, { state: 'empty', angle: 30 }, { state: 'empty', angle: 90 }]}
										approach={{ bearing: 158, gap: 0.9 }}
										enemies={[
											{ kind: 'triangle', angle: 205, radius: 215 },
											{ kind: 'fork', angle: 322, radius: 200 },
											{ kind: 'ring', angle: 84, radius: 235 },
										]}
									/>
								</div>
								<div style={{ ...labelStyle, fontSize: 10, marginTop: 6 }}>the watch · read-only · the same 20 hz</div>
							</div>
							<div style={{ width: 344, height: '100%' }}>
								<Board
									wave='05'
									budget='60'
									budgetLeft='36'
									slots='3/5'
									clock='05:36'
									refilling={1}
									integrity='82'
									credits='76'
									energy='18/24'
									modules='2/5'
									kills='41'
									highest='05'
									restarts='1'
									records={{ journal: 'wave 4 clear · split 04:09', tree: 'energy II owned · 2 families unlocked' }}
								/>
							</div>
						</div>
						<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, marginTop: 10 }}>
							<span style={{ fontFamily: MONO, fontSize: 11.5, color: C.muted }}>
								the seat's last read · the browser's last frame · one world
							</span>
							<Stamp tick='6720' clock='05:36' age='180 ms' style={{ borderTop: 'none', paddingTop: 0 }} />
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind='▨ what stays open'>
				The daemon's IPC and idle exit; the distro's provider credentials; the pendant footer; the seat
				convention for a second human. The sketch ends at the door.
			</Margin>
			<Margin kind='the promise'>
				The tower holds the line while the world runs — rewrite its modules to survive. The agent plays; you
				keep the seat.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Watch;
