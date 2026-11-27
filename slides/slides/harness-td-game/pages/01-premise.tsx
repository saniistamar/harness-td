import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { Field, Fact } from '../components/Plain';
import Spread from '../components/Spread';
import { base } from '../theme';

const Premise: Page = () => (
  <div style={base}>
    <Head
      kicker="01 · premise"
      title="the tower is a program"
      lede="The defense runs on a server the player cannot touch. Its programs can change while the world keeps running."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 01 — THE ARENA">
          <div style={{ display: 'flex', gap: 16, height: '100%', padding: 18, boxSizing: 'border-box' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Field enemies={4} modules={2} />
            </div>
            <div style={{ width: 390, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <Fact n="WORLD" title="runs at 20 Hz">One tick is 50 ms. A wave is 1200 ticks.</Fact>
              <Fact n="PROGRAM" title="executes each tick">Each module runs a node program; flow nodes spend ticks.</Fact>
              <Fact n="PLAYER" title="proposes a rewrite">A valid push stages and applies at the next tick.</Fact>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="PRODUCT.md § Product Purpose">
        <Claim kind="settled" />
        The product's success test: a visitor watches the world and understands in seconds that the
        defense executing is editable code.
      </Margin>
      <Margin kind="source" cite="AGENTS.md § The hard barrier">
        <Claim kind="settled" />
        The authoritative game is the SpacetimeDB module in the appliance. A sprite may change
        freely; it cannot corrupt the game. The only path in is the frontman's allowlisted proxy.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Premise;
