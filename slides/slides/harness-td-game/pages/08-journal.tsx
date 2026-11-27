import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, proseStyle } from '../theme';

const SOURCES = [
  { tag: 'SYSTEM', title: 'module rows', note: 'load accepted · load refused · effect · death · restart' },
  { tag: 'AGENT', title: 'post_journal', note: 'short prose · attributable · capped' },
] as const;

type Entry = { tick: string; kind: 'SYSTEM' | 'AGENT'; text: string; note?: string };

const BEFORE_RESTART: Entry[] = [
  { tick: 't0001', kind: 'SYSTEM', text: 'boot program in force · no author load yet' },
  { tick: 't0421', kind: 'SYSTEM', text: 'load refused · sentry · 78,412 B / 65,536 B · guard still live', note: 'refused' },
  { tick: 't0422', kind: 'AGENT', text: 'I split the rotate node; 41,204 B now', note: 'rewrite' },
  { tick: 't0437', kind: 'SYSTEM', text: 'load accepted · sentry · frame restarts, target nearest', note: 'accepted' },
  { tick: 't0677', kind: 'SYSTEM', text: 'effect · sentry · 0 leaks · 12 kills over 240t', note: 'consequence' },
  { tick: 't0918', kind: 'SYSTEM', text: 'tower death · wave restarts from tick 0', note: 'consequence' },
];

const AFTER_RESTART: Entry[] = [
  { tick: 't0934', kind: 'AGENT', text: 'No program holds the shield; next load will change target mode.', note: 'next load' },
];

function JournalRow({ entry }: { entry: Entry }) {
  const system = entry.kind === 'SYSTEM';
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '62px 84px 1fr 102px',
        gap: 10,
        alignItems: 'baseline',
        padding: '10px 0',
        borderTop: `1px solid ${C.ring}`,
      }}
    >
      <span style={{ fontFamily: MONO, fontSize: 12, color: entry.note === 'consequence' ? C.amberDeep : C.muted }}>{entry.tick}</span>
      <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.1em', color: system ? 'var(--osd-accent)' : C.muted }}>{entry.kind}</span>
      <span style={system ? { ...monoStyle, fontSize: 14 } : { ...proseStyle, fontSize: 17 }}>
        {entry.note === 'consequence' ? '↳ ' : ''}
        {entry.text}
      </span>
      <span style={{ ...monoStyle, fontSize: 10, color: C.muted, textAlign: 'right' }}>{entry.note ?? ''}</span>
    </div>
  );
}

const Journal: Page = () => (
  <div style={base}>
    <Head
      kicker="08 · the journal"
      title="two authors, one timeline"
      lede="The module records what happened. The agent posts what it was trying to do. Read down, the rows close a loop; the journal never replays the transcript."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 08 — THE JOURNAL">
          <div style={{ padding: '14px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              {SOURCES.map((source) => (
                <div key={source.tag} style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: '9px 12px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.12em', color: 'var(--osd-accent)' }}>{source.tag}</span>
                    <Claim kind="proposed" />
                  </div>
                  <div style={{ fontFamily: DISPLAY, fontSize: 21, fontWeight: 600, marginTop: 3 }}>{source.title}</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 3 }}>{source.note}</div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <span style={labelStyle}>one run · ordered by tick</span>
              <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>the loop: refusal → rewrite → load → effect → death → response</span>
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0 5px', fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.muted }}>
                <span>wave 1 · boot</span>
                <span style={{ flex: 1, borderTop: `1px dashed ${C.ring}` }} />
              </div>
              {BEFORE_RESTART.map((entry) => (
                <JournalRow key={entry.tick} entry={entry} />
              ))}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0 5px', fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--osd-accent)' }}>
                <span>wave 1 · restarted · clock at tick 0</span>
                <span style={{ flex: 1, borderTop: `1px dashed ${C.amberDim}` }} />
              </div>
              {AFTER_RESTART.map((entry) => (
                <JournalRow key={entry.tick} entry={entry} />
              ))}
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 9, display: 'flex', justifyContent: 'space-between', gap: 18 }}>
              <span>action rows are facts · prose rows are intent · no transcript, no inferred events</span>
              <span style={{ display: 'flex', gap: 6, alignItems: 'baseline', textAlign: 'right' }}>
                <Claim kind="proposed" />
                <span>a wall-clock author time beside each tick is proposed — author time is not world time</span>
              </span>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="harness-td-game · this spread">
        <Claim kind="proposed" />
        The module writes action rows in the same tick as the action. Refusals, effects and tower
        deaths are recorded by the system, not guessed from row diffs; each one gives the next
        prose row its reason.
      </Margin>
      <Margin kind="source" cite="AGENTS.md § What this is; docs/architecture.md § The module">
        <Claim kind="settled" />
        The module owns world writes and publishes public rows. No journal table exists today; the
        prose note arrives through a reducer, not through a transcript read.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Journal;
