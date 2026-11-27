import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const STEPS = [
  { tag: 'PLAYER', title: 'steers', note: 'prompts, outside the browser', claim: 'proposed' },
  { tag: 'AGENT', title: 'writes', note: 'modified pi-coding-agent', claim: 'proposed' },
  { tag: 'LOAD', title: 'loads', note: 'public headless API', claim: 'settled' },
  { tag: 'WORLD', title: 'swaps', note: 'valid program, next tick', claim: 'settled' },
] as const;

const READS = [
  ['program in force', 'the node graph now running'],
  ['pending change', 'target module · staged json'],
  ['last result', 'load accepted · E_* refusal'],
  ['journal', 'module rows and agent prose, interleaved by tick'],
] as const;

const Author: Page = () => (
  <div style={base}>
    <Head
      kicker="07 · the author"
      title="the player steers, the agent writes"
      lede="A modified pi-coding-agent plays through the same public API. The browser reads the world and the journal; it offers no write control."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 07 — THE AUTHOR LOOP">
          <div style={{ padding: '20px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
              {STEPS.map((step, i) => (
                <div key={step.tag} style={{ display: 'flex', alignItems: 'stretch', flex: 1, minWidth: 0 }}>
                  <div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: '10px 12px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                      <span style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.12em', color: C.muted }}>{step.tag}</span>
                      <Claim kind={step.claim} />
                    </div>
                    <div style={{ fontFamily: DISPLAY, fontSize: 25, fontWeight: 600, marginTop: 4 }}>{step.title}</div>
                    <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 5 }}>{step.note}</div>
                  </div>
                  {i < STEPS.length - 1 && (
                    <span style={{ fontFamily: MONO, fontSize: 18, color: C.muted, alignSelf: 'center', padding: '0 5px' }}>→</span>
                  )}
                </div>
              ))}
            </div>
            <div style={labelStyle}>what the browser may read</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              {READS.map(([title, note]) => (
                <div key={title} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                  <div style={{ fontFamily: DISPLAY, fontSize: 19, fontWeight: 600 }}>{title}</div>
                  <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 4 }}>{note}</div>
                </div>
              ))}
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={labelStyle}>the read path</span>
              {['world rows', 'program row', 'journal rows'].map((source) => (
                <span key={source} style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '8px 10px', fontFamily: MONO, fontSize: 11, color: C.muted }}>{source}</span>
              ))}
              <span style={{ fontFamily: MONO, fontSize: 18, color: C.muted }}>→</span>
              <span style={{ flex: 1, border: `1px solid var(--osd-accent)`, padding: '8px 10px', fontFamily: MONO, fontSize: 11, color: 'var(--osd-accent)', textAlign: 'center' }}>one read-only view · no load control</span>
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 11 }}>
              <Claim kind="proposed" />the steering surface and the journal read are sketches; the load path is not
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="AGENTS.md § What this is; scripts/push-program.mjs">
        <Claim kind="settled" />
        Agents already write programs through the public API. The headless proof uses the same
        validation and hot-swap path as a client load.
      </Margin>
      <Margin kind="source" cite="harness-td-game · this spread">
        <Claim kind="proposed" />
        The steered pi-coding-agent and the read-only inspector are proposals. No engine rule,
        refusal code or tick cost changes with them.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Author;
