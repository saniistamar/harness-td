import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, base, kickerStyle, labelStyle, ledeStyle, plateStyle } from '../theme';

const Oracle: Page = () => (
  <div style={base}>
    <Head
      kicker="decide nodes"
      title="the oracle is a queue, not a call"
      lede="noul, choice, score. The module writes a private job; htd-server is the only executor."
    />
    <div style={{ display: 'flex', gap: 28, height: 540, marginTop: 54 }}>
      <div style={{ ...plateStyle, flex: 1, padding: 28 }}>
        <div style={{ ...plateStyle, height: 88, padding: 12 }}>
          <div style={labelStyle}>decide.* — 40 ticks</div>
          <div style={{ ...ledeStyle, fontSize: 23, lineHeight: 1.3 }}>
            inputs become the state string; instructions are node config
          </div>
        </div>
        <div style={{ textAlign: 'center', fontSize: 34, color: C.amberDeep }}>↓</div>
        <div style={{ ...plateStyle, height: 88, padding: 12 }}>
          <div style={labelStyle}>decide_requests — private</div>
          <div style={{ ...ledeStyle, fontSize: 23, lineHeight: 1.3 }}>
            digest · state · question · requested_at
          </div>
        </div>
        <div style={{ textAlign: 'center', fontSize: 34, color: C.amberDeep }}>↓</div>
        <div style={{ ...plateStyle, height: 88, padding: 12 }}>
          <div style={labelStyle}>htd-server — /call pending_jobs</div>
          <div style={{ ...ledeStyle, fontSize: 23, lineHeight: 1.3 }}>
            claims the system role by deposited token, then calls the gateway
          </div>
        </div>
        <div style={{ textAlign: 'center', fontSize: 34, color: C.amberDeep }}>↓</div>
        <div style={{ ...plateStyle, height: 88, padding: 12 }}>
          <div style={labelStyle}>decide_answers — public</div>
          <div style={{ ...ledeStyle, fontSize: 23, lineHeight: 1.3 }}>
            answer · source · model · value.decision
          </div>
        </div>
      </div>
      <div style={{ width: 500, paddingTop: 10 }}>
        <div style={{ ...kickerStyle, fontSize: 20 }}>two rules</div>
        <ul style={{ fontSize: 29, lineHeight: 1.65, marginTop: 24, paddingLeft: 34 }}>
          <li>the module makes no external calls</li>
          <li>the role is a capability, not an identity</li>
          <li>one decide pends per frame</li>
          <li>the TTL lives on the request row</li>
        </ul>
        <div style={{ ...ledeStyle, fontSize: 26, marginTop: 40, color: C.amber }}>
          SpacetimeDB queues. The host executes.
        </div>
      </div>
    </div>
    <Footer />
  </div>
);

export default Oracle;
