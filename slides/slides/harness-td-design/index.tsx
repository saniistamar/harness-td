import type { DesignSystem, Page, SlideMeta } from '@open-slide/core';
import { useSlidePageNumber } from '@open-slide/core';

// The Board's own palette and voice, carried from the design worktree's
// htd-web/src/tokens.ts and DESIGN.md. The game self-hosts Saira and
// Spline Sans Mono; a slide cannot add dependencies, so it asks the font
// host for the same faces and falls back to Arial Narrow / ui-monospace.
export const design: DesignSystem = {
  palette: {
    bg: '#101318',
    text: '#e9e3d3',
    accent: '#ffbe5c',
  },
  fonts: {
    display: '"Saira Condensed", "Arial Narrow", sans-serif',
    body: '"Spline Sans Mono", ui-monospace, monospace',
  },
  typeScale: { hero: 170, body: 36 },
  radius: 4,
};

const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@600;700&family=Spline+Sans+Mono:wght@400;600&display=swap';
const FONT_LINK_ID = 'osd-webfont-harness-td-design';
if (typeof document !== 'undefined') {
  let link = document.getElementById(FONT_LINK_ID) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.href !== FONT_HREF) link.href = FONT_HREF;
}

const C = {
  panel: '#151a20',
  surface: '#1e242b',
  node: '#12161b',
  ground: '#0b0d10',
  ring: '#2b2f36',
  ringFaint: '#191d22',
  muted: '#9d9681',
  amberDeep: '#d99a3d',
  amberDim: '#8a5f26',
  sage: '#95bd74',
  danger: '#e2584a',
  flowHeader: '#453a20',
  valueHeader: '#2b323a',
} as const;

const base: React.CSSProperties = {
  width: '100%',
  height: '100%',
  boxSizing: 'border-box',
  position: 'relative',
  padding: '120px 120px 100px',
  background: 'var(--osd-bg)',
  color: 'var(--osd-text)',
  fontFamily: 'var(--osd-font-body)',
};

const kickerStyle: React.CSSProperties = {
  fontSize: 24,
  color: 'var(--osd-accent)',
  letterSpacing: '0.2em',
  textTransform: 'uppercase',
};

const headingStyle: React.CSSProperties = {
  fontFamily: 'var(--osd-font-display)',
  fontSize: 76,
  fontWeight: 700,
  lineHeight: 1.08,
  letterSpacing: '0.02em',
  margin: 0,
  textTransform: 'lowercase',
};

const ledeStyle: React.CSSProperties = {
  fontSize: 32,
  lineHeight: 1.45,
  margin: 0,
  maxWidth: 1580,
};

const plateStyle: React.CSSProperties = {
  border: `1px solid ${C.ring}`,
  borderRadius: 'var(--osd-radius)',
  background: C.panel,
};

const labelStyle: React.CSSProperties = {
  fontSize: 20,
  color: C.muted,
  letterSpacing: '0.16em',
  textTransform: 'uppercase',
};

const Head = ({
  kicker,
  title,
  lede,
}: {
  kicker: string;
  title: string;
  lede?: string;
}) => (
  <div>
    <div style={kickerStyle}>{kicker}</div>
    <h2 style={{ ...headingStyle, marginTop: 16 }}>{title}</h2>
    {lede ? <p style={{ ...ledeStyle, marginTop: 16 }}>{lede}</p> : null}
  </div>
);

const Footer = () => {
  const { current, total } = useSlidePageNumber();
  return (
    <div
      style={{
        position: 'absolute',
        left: 120,
        right: 120,
        bottom: 34,
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: 22,
        letterSpacing: '0.16em',
        color: C.muted,
      }}
    >
      <span>harness-td · design sketchbook</span>
      <span>
        {String(current).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </span>
    </div>
  );
};

const Cell = ({
  value,
  size = 88,
  width = 120,
  amber = false,
}: {
  value: string;
  size?: number;
  width?: number;
  amber?: boolean;
}) => (
  <div
    style={{
      width,
      height: size,
      boxSizing: 'border-box',
      background: C.surface,
      border: `1px solid ${C.ring}`,
      borderRadius: 'var(--osd-radius)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'var(--osd-font-display)',
      fontSize: Math.round(size * 0.62),
      fontWeight: 700,
      letterSpacing: '0.08em',
      color: amber ? 'var(--osd-accent)' : 'var(--osd-text)',
      boxShadow: 'inset 0 -6px 0 rgba(0,0,0,0.35)',
    }}
  >
    {value}
  </div>
);

const Row = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
    <span style={{ ...labelStyle, width: 118 }}>{label}</span>
    {children}
  </div>
);

const Dot = ({ x, y, shield = false }: { x: number; y: number; shield?: boolean }) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      width: shield ? 26 : 20,
      height: shield ? 26 : 20,
      borderRadius: shield ? 4 : '50%',
      background: shield ? C.ivory : 'var(--osd-accent)',
      opacity: 0.8,
    }}
  />
);

const NodeChip = ({
  label,
  x,
  y,
  cost,
  selected = false,
}: {
  label: string;
  x: number;
  y: number;
  cost: string;
  selected?: boolean;
}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      width: 210,
      background: C.node,
      border: `1px solid ${selected ? 'var(--osd-accent)' : C.ring}`,
      borderRadius: 'var(--osd-radius)',
    }}
  >
    <div
      style={{
        height: 34,
        background: C.flowHeader,
        paddingLeft: 12,
        display: 'flex',
        alignItems: 'center',
        fontFamily: 'var(--osd-font-display)',
        fontSize: 26,
        fontWeight: 700,
      }}
    >
      {label}
    </div>
    <div style={{ padding: '10px 12px', fontSize: 18, color: C.muted }}>
      {cost === 'free'
        ? 'value node · no tick cost'
        : `in → next · ${cost} tick${cost === '0' ? '' : 's'}`}
    </div>
  </div>
);

const Step = ({
  n,
  title,
  detail,
}: {
  n: string;
  title: string;
  detail: string;
}) => (
  <div style={{ ...plateStyle, width: 380, height: 210, padding: 24 }}>
    <div style={{ ...kickerStyle, fontSize: 20 }}>{n}</div>
    <div
      style={{
        fontFamily: 'var(--osd-font-display)',
        fontSize: 40,
        fontWeight: 700,
        marginTop: 14,
      }}
    >
      {title}
    </div>
    <p style={{ ...ledeStyle, fontSize: 23, marginTop: 10 }}>{detail}</p>
  </div>
);

// ---- Page 01 -----------------------------------------------------------------

const Cover: Page = () => (
  <div style={{ ...base, paddingTop: 190 }}>
    <div
      style={{
        position: 'absolute',
        right: 110,
        top: 190,
        width: 560,
        height: 560,
        borderRadius: '50%',
        border: `1px solid ${C.ringFaint}`,
      }}
    />
    <div
      style={{
        position: 'absolute',
        right: 210,
        top: 290,
        width: 360,
        height: 360,
        borderRadius: '50%',
        border: `1px solid ${C.ring}`,
      }}
    />
    <div
      style={{
        position: 'absolute',
        right: 350,
        top: 430,
        width: 80,
        height: 80,
        borderRadius: '50%',
        border: `2px solid ${C.sage}`,
      }}
    />
    <div style={kickerStyle}>sketch 01 — design documentation</div>
    <h1
      style={{
        fontFamily: 'var(--osd-font-display)',
        fontSize: 'var(--osd-size-hero)',
        fontWeight: 700,
        lineHeight: 1,
        margin: '28px 0 0',
      }}
    >
      harness-td
    </h1>
    <div
      style={{
        fontFamily: 'var(--osd-font-display)',
        fontSize: 74,
        color: 'var(--osd-accent)',
        letterSpacing: '0.04em',
        marginTop: 18,
      }}
    >
      design sketchbook
    </div>
    <p style={{ ...ledeStyle, maxWidth: 1080, marginTop: 44 }}>
      the tower holds the line while the world runs — rewrite its modules
      to survive.
    </p>
    <div style={{ ...labelStyle, marginTop: 70 }}>
      the game · its screens · the rules behind them
    </div>
    <Footer />
  </div>
);

// ---- Page 02 -----------------------------------------------------------------

const Premise: Page = () => (
  <div style={base}>
    <Head
      kicker="the premise"
      title="the tower is a program"
      lede="Each defense module is a visual node program. The server validates it, then hot-swaps it while the wave runs."
    />
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 30,
        marginTop: 70,
      }}
    >
      <div style={{ ...plateStyle, width: 360, height: 210, padding: 26 }}>
        <div style={labelStyle}>player / agent</div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 22 }}>writes</div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          a graph, not a binary
        </div>
      </div>
      <div style={{ fontSize: 44, color: C.amberDeep }}>→</div>
      <div style={{ ...plateStyle, width: 380, height: 210, padding: 26 }}>
        <div style={labelStyle}>program.json</div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 22 }}>
          flow + value nodes
        </div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          costed, validated, hot-swapped
        </div>
      </div>
      <div style={{ fontSize: 44, color: C.amberDeep }}>→</div>
      <div style={{ ...plateStyle, width: 380, height: 210, padding: 26 }}>
        <div style={labelStyle}>public API</div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 22 }}>
          push_program
        </div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          same door as the SPA
        </div>
      </div>
      <div style={{ fontSize: 44, color: C.amberDeep }}>→</div>
      <div style={{ ...plateStyle, width: 320, height: 210, padding: 26 }}>
        <div style={labelStyle}>live world</div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 22 }}>
          rows at 20 Hz
        </div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          the show is the defense
        </div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 66, color: C.amber }}>
      No runner sits on the player's machine. The running code stays on the
      sprite.
    </p>
    <Footer />
  </div>
);

// ---- Page 03 -----------------------------------------------------------------

const Appliance: Page = () => (
  <div style={base}>
    <Head
      kicker="the appliance"
      title="one sprite runs the whole game"
      lede="A fresh sprite boots from one setup script. The browser never speaks to the database directly."
    />
    <div
      style={{
        ...plateStyle,
        height: 500,
        marginTop: 66,
        padding: 34,
        display: 'flex',
        gap: 30,
      }}
    >
      <div style={{ width: 280, paddingTop: 90 }}>
        <div style={labelStyle}>browser</div>
        <div style={{ ...headingStyle, fontSize: 40, marginTop: 14 }}>the board</div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          spectate or override
        </div>
      </div>
      <div style={{ fontSize: 40, color: C.amberDeep, paddingTop: 110 }}>→</div>
      <div
        style={{
          flex: 1,
          border: `1px solid ${C.amberDim}`,
          borderRadius: 'var(--osd-radius)',
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        <div style={{ ...kickerStyle, fontSize: 20 }}>the sprite — trust boundary</div>
        <div style={{ ...plateStyle, height: 118, padding: 20 }}>
          <div style={labelStyle}>phoenix frontman</div>
          <div style={{ ...ledeStyle, fontSize: 26, marginTop: 8 }}>
            serves the SPA · proxies only /stdb
          </div>
        </div>
        <div style={{ ...plateStyle, height: 118, padding: 20 }}>
          <div style={labelStyle}>spacetime module</div>
          <div style={{ ...ledeStyle, fontSize: 26, marginTop: 8 }}>
            world · wave · language · scorecard
          </div>
        </div>
        <div style={{ ...plateStyle, height: 92, padding: 20 }}>
          <div style={labelStyle}>oracle runner</div>
          <div style={{ ...ledeStyle, fontSize: 26, marginTop: 8 }}>
            drains the queue · sole executor
          </div>
        </div>
      </div>
      <div style={{ fontSize: 40, color: C.amberDeep, paddingTop: 110 }}>←</div>
      <div style={{ width: 280, paddingTop: 90 }}>
        <div style={labelStyle}>coding agent</div>
        <div style={{ ...headingStyle, fontSize: 40, marginTop: 14 }}>
          push-program
        </div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          headless proof of the same door
        </div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 40, color: C.amber }}>
      The hard barrier: sprite freedom cannot corrupt the game.
    </p>
    <Footer />
  </div>
);

// ---- Page 04 -----------------------------------------------------------------

const Spectate: Page = () => (
  <div style={base}>
    <Head
      kicker="screen 01 — spectate"
      title="the live board"
      lede="Spectating is the default. No login, no click first. The arena leads; the board announces it."
    />
    <div style={{ display: 'flex', gap: 26, height: 545, marginTop: 54 }}>
      <div
        style={{
          flex: 1,
          background: C.ground,
          border: `1px solid ${C.ring}`,
          borderRadius: 'var(--osd-radius)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 180,
            top: 20,
            width: 700,
            height: 700,
            borderRadius: '50%',
            border: `1px solid ${C.ringFaint}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 270,
            top: 110,
            width: 520,
            height: 520,
            borderRadius: '50%',
            border: `1px solid ${C.ring}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 360,
            top: 200,
            width: 340,
            height: 340,
            borderRadius: '50%',
            border: `1px dashed ${C.ring}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 516,
            top: 356,
            width: 30,
            height: 30,
            borderRadius: '50%',
            border: `3px solid ${C.sage}`,
          }}
        />
        <Dot x={300} y={150} />
        <Dot x={430} y={90} shield />
        <Dot x={620} y={140} />
        <Dot x={780} y={250} />
        <Dot x={250} y={320} />
        <Dot x={370} y={410} shield />
        <Dot x={740} y={440} />
        <Dot x={520} y={470} />
        <div style={{ position: 'absolute', left: 26, top: 22, ...labelStyle }}>
          the arena — spawn rim, module orbits, vectors
        </div>
      </div>
      <div
        style={{
          width: 470,
          ...plateStyle,
          padding: 22,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            fontFamily: 'var(--osd-font-display)',
            fontSize: 32,
            color: C.ivory,
            borderBottom: `1px solid ${C.ring}`,
            paddingBottom: 12,
          }}
        >
          harness-td
        </div>
        <Row label="wave">
          <Cell value="07" size={78} width={118} amber />
        </Row>
        <Row label="next wave">
          <div style={{ display: 'flex', gap: 8 }}>
            <Cell value="0" size={56} width={52} />
            <Cell value="0" size={56} width={52} />
            <Cell value="1" size={56} width={52} />
            <Cell value="9" size={56} width={52} />
          </div>
        </Row>
        <div
          style={{
            height: 8,
            background: `repeating-linear-gradient(to right, ${C.amberDim} 0 26px, ${C.ringFaint} 26px 44px)`,
          }}
        />
        <Row label="roll">
          <Cell value="SWARM" size={52} width={180} amber />
        </Row>
        <div style={{ ...plateStyle, padding: 12, ...labelStyle }}>
          module 1 · live
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 22,
            color: C.ivory,
          }}
        >
          <span>integrity 85</span>
          <span>resource 12339</span>
          <span>kills 2699</span>
        </div>
        <div
          style={{
            marginTop: 'auto',
            border: `1px solid ${C.amberDim}`,
            color: 'var(--osd-accent)',
            padding: '12px 14px',
            textAlign: 'center',
            fontSize: 22,
            letterSpacing: '0.16em',
          }}
        >
          play — manual override
        </div>
      </div>
    </div>
    <Footer />
  </div>
);

// ---- Page 05 -----------------------------------------------------------------

const Grammar: Page = () => (
  <div style={base}>
    <Head
      kicker="the board's grammar"
      title="one fold means one change"
      lede="A split-flap cell carries every announcement. Simulation noise stays as quiet tabular text."
    />
    <div
      style={{
        ...plateStyle,
        height: 475,
        marginTop: 66,
        padding: 40,
        display: 'flex',
        alignItems: 'center',
        gap: 80,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Cell value="S" size={190} width={150} />
        <Cell value="W" size={190} width={150} />
        <Cell value="A" size={190} width={150} amber />
        <Cell value="R" size={190} width={150} />
        <Cell value="M" size={190} width={150} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ ...kickerStyle, fontSize: 20 }}>the fold</div>
        <ul style={{ fontSize: 30, lineHeight: 1.6, marginTop: 22, paddingLeft: 36 }}>
          <li>amber appears once, on the signal</li>
          <li>ivory glyphs sit on charcoal plate</li>
          <li>an empty row reads —, never a guess</li>
          <li>only semantic state earns motion</li>
        </ul>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 44, color: C.amber }}>
      The anti-reference is a gray developer console. The world is the show.
    </p>
    <Footer />
  </div>
);

// ---- Page 06 -----------------------------------------------------------------

const Rows: Page = () => (
  <div style={base}>
    <Head
      kicker="the data"
      title="the board tells the truth"
      lede="Every surface reads a public row. The first subscription application renders silently."
    />
    <div style={{ ...plateStyle, marginTop: 62, padding: 34 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${C.ring}`,
          paddingBottom: 18,
          ...labelStyle,
        }}
      >
        <span style={{ width: 420 }}>row</span>
        <span style={{ flex: 1 }}>surface</span>
        <span style={{ width: 300 }}>cadence</span>
      </div>
      <div style={{ display: 'flex', padding: '22px 0', borderBottom: `1px solid ${C.ringFaint}`, fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>world</span>
        <span style={{ flex: 1 }}>integrity · resource · kills · degradation</span>
        <span style={{ width: 300, color: C.muted }}>20 Hz</span>
      </div>
      <div style={{ display: 'flex', padding: '22px 0', borderBottom: `1px solid ${C.ringFaint}`, fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>wave_states</span>
        <span style={{ flex: 1 }}>wave number · clock · roll announcement</span>
        <span style={{ width: 300, color: C.muted }}>boundary</span>
      </div>
      <div style={{ display: 'flex', padding: '22px 0', borderBottom: `1px solid ${C.ringFaint}`, fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>modules</span>
        <span style={{ flex: 1 }}>LIVE · STAGED · IDLE roster</span>
        <span style={{ width: 300, color: C.muted }}>on push</span>
      </div>
      <div style={{ display: 'flex', padding: '22px 0', borderBottom: `1px solid ${C.ringFaint}`, fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>enemies · projectiles</span>
        <span style={{ flex: 1 }}>the arena canvas, interpolated</span>
        <span style={{ width: 300, color: C.muted }}>20 Hz</span>
      </div>
      <div style={{ display: 'flex', padding: '22px 0', fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>decide_answers</span>
        <span style={{ flex: 1 }}>value.decision, source, model</span>
        <span style={{ width: 300, color: C.muted }}>on answer</span>
      </div>
    </div>
    <Footer />
  </div>
);

// ---- Page 07 -----------------------------------------------------------------

const Override: Page = () => (
  <div style={base}>
    <Head
      kicker="screen 02 — play mode"
      title="play — manual override"
      lede="Viewing stays open. Editing is one deliberate step away behind a gate."
    />
    <div
      style={{
        ...plateStyle,
        height: 545,
        marginTop: 54,
        padding: 24,
        display: 'flex',
        gap: 24,
      }}
    >
      <div style={{ width: 1130, display: 'flex', gap: 16 }}>
        <div style={{ ...plateStyle, width: 250, padding: 18 }}>
          <div style={labelStyle}>palette</div>
          <div style={{ ...ledeStyle, fontSize: 24, marginTop: 16, lineHeight: 1.8 }}>
            start 0
            <br />
            rotate 1
            <br />
            fire 3
            <br />
            wait 1
            <br />
            decide.noul 40
          </div>
        </div>
        <div
          style={{
            ...plateStyle,
            flex: 1,
            background: C.node,
            position: 'relative',
            padding: 18,
            ...labelStyle,
          }}
        >
          graph — click to place, drag to wire
          <NodeChip label="start" x={60} y={80} cost="0" />
          <NodeChip label="rotate" x={340} y={80} cost="1" selected />
          <NodeChip label="fire" x={60} y={280} cost="3" />
        </div>
        <div style={{ width: 230, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ ...plateStyle, height: 250, padding: 18 }}>
            <div style={labelStyle}>library</div>
            <div style={{ ...ledeStyle, fontSize: 23, marginTop: 16 }}>
              guard-v3 · live
              <br />
              shield-mix · idle
            </div>
          </div>
          <div style={{ ...plateStyle, flex: 1, padding: 18 }}>
            <div style={labelStyle}>controls</div>
            <div style={{ ...ledeStyle, fontSize: 23, marginTop: 16 }}>
              push · reset · name
            </div>
          </div>
        </div>
      </div>
      <div
        style={{
          width: 370,
          ...plateStyle,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        <div style={labelStyle}>board stays visible</div>
        <Row label="wave">
          <Cell value="07" size={66} width={92} amber />
        </Row>
        <Row label="roll">
          <Cell value="ARMORED" size={46} width={160} amber />
        </Row>
        <div style={{ ...labelStyle, marginTop: 'auto' }}>close override · Esc</div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 28 }}>
      The auth mechanism is still undecided. The gate renders the affordance only.
    </p>
    <Footer />
  </div>
);

// ---- Page 08 -----------------------------------------------------------------

const Editor: Page = () => (
  <div style={base}>
    <Head
      kicker="screen 03 — the node editor"
      title="the program is the protagonist"
      lede="Flow nodes spend ticks. Value nodes are pure. One module owns one execution frame."
    />
    <div
      style={{
        ...plateStyle,
        height: 545,
        marginTop: 54,
        padding: 26,
        display: 'flex',
        gap: 22,
      }}
    >
      <div style={{ width: 270, ...plateStyle, padding: 18 }}>
        <div style={labelStyle}>flow</div>
        <div style={{ ...ledeStyle, fontSize: 23, marginTop: 12, lineHeight: 1.5 }}>
          start
          <br />
          rotate
          <br />
          fire
          <br />
          wait
          <br />
          if
        </div>
        <div style={{ ...labelStyle, marginTop: 22 }}>value</div>
        <div style={{ ...ledeStyle, fontSize: 23, marginTop: 12, lineHeight: 1.5 }}>
          target
          <br />
          bearing
          <br />
          lead
          <br />
          constant
        </div>
      </div>
      <div
        style={{
          flex: 1,
          background: C.node,
          border: `1px solid ${C.ring}`,
          borderRadius: 'var(--osd-radius)',
          position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', left: 34, top: 26, ...labelStyle }}>
          program graph — flow + value nodes
        </div>
        <NodeChip label="start" x={60} y={130} cost="0" />
        <NodeChip label="target" x={340} y={100} cost="free" />
        <NodeChip label="rotate" x={340} y={250} cost="1" selected />
        <NodeChip label="fire" x={660} y={250} cost="3" />
        <NodeChip label="wait" x={660} y={80} cost="1" />
        <div
          style={{
            position: 'absolute',
            left: 270,
            top: 164,
            width: 70,
            borderTop: `2px solid ${C.amberDeep}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 270,
            top: 314,
            width: 70,
            borderTop: `2px solid ${C.amberDeep}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 550,
            top: 314,
            width: 110,
            borderTop: `2px solid ${C.amberDeep}`,
          }}
        />
      </div>
      <div style={{ width: 310, ...plateStyle, padding: 18 }}>
        <div style={labelStyle}>selected — rotate</div>
        <div style={{ ...ledeStyle, fontSize: 25, marginTop: 18 }}>
          speed: value
          <br />
          tick cost: 1
          <br />
          exec out: next
        </div>
        <div style={{ ...labelStyle, marginTop: 40, color: 'var(--osd-accent)' }}>
          node badge: decide.*
        </div>
        <div style={{ ...ledeStyle, fontSize: 23, marginTop: 10 }}>
          an oracle node wears a marker even when idle
        </div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 28 }}>
      The palette mirrors the Rust registry. A refused graph never replaces the live one.
    </p>
    <Footer />
  </div>
);

// ---- Page 09 -----------------------------------------------------------------

const Lifecycle: Page = () => (
  <div style={base}>
    <Head
      kicker="the lifecycle"
      title="a push becomes behavior"
      lede="The staged row is the promise. The next tick makes it true."
    />
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 72 }}>
      <Step n="01" title="author" detail="place nodes and wires in the override drawer" />
      <div style={{ fontSize: 38, color: C.amberDeep }}>→</div>
      <Step n="02" title="validate" detail="server checks shape, costs, exec cycles" />
      <div style={{ fontSize: 38, color: C.amberDeep }}>→</div>
      <Step n="03" title="stage" detail="pendingJson lands; roster reads STAGED" />
      <div style={{ fontSize: 38, color: C.amberDeep }}>→</div>
      <Step n="04" title="swap" detail="next tick carries the frame by node identity" />
    </div>
    <div
      style={{
        ...plateStyle,
        height: 180,
        marginTop: 56,
        padding: 24,
        display: 'flex',
        alignItems: 'center',
        gap: 36,
      }}
    >
      <div style={{ ...labelStyle, width: 200 }}>refusal surface</div>
      <div
        style={{
          border: `1px solid ${C.danger}`,
          color: C.danger,
          padding: '14px 20px',
          fontSize: 26,
        }}
      >
        E_CYCLE — exec graph contains a loop
      </div>
      <div style={{ ...ledeStyle, fontSize: 26 }}>
        The refusal stays on screen until the next attempt. The old program
        keeps running.
      </div>
    </div>
    <Footer />
  </div>
);

// ---- Page 10 -----------------------------------------------------------------

const Waves: Page = () => (
  <div style={base}>
    <Head
      kicker="hidden randomness"
      title="the wave rolls when it arrives"
      lede="A keyed chain feeds the world. Boundary rolls are announced; elite stats stay hidden until the spawn row appears."
    />
    <div style={{ display: 'flex', gap: 24, height: 470, marginTop: 58 }}>
      <div style={{ ...plateStyle, width: 520, padding: 26 }}>
        <div style={labelStyle}>private — rng_secrets</div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 20 }}>
          ChaCha12 forward chain
        </div>
        <div style={{ ...ledeStyle, fontSize: 25, marginTop: 16 }}>
          the seed advances after every observable draw of the tick
        </div>
        <div style={{ fontSize: 44, color: C.amberDeep, marginTop: 26 }}>↓</div>
        <div style={{ ...labelStyle, marginTop: 10 }}>public — spawn rows</div>
        <div style={{ ...ledeStyle, fontSize: 25, marginTop: 10 }}>
          kind · angle · elite stats · wave modifier
        </div>
        <div style={{ ...labelStyle, color: C.muted, marginTop: 30 }}>
          no path back from rows to seed
        </div>
      </div>
      <div style={{ ...plateStyle, flex: 1, padding: 30 }}>
        <div style={labelStyle}>boundary announcement</div>
        <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
          <Cell value="07" size={96} width={132} amber />
          <Cell value="SURGE" size={96} width={300} amber />
        </div>
        <div style={{ ...ledeStyle, fontSize: 27, marginTop: 30 }}>
          pacing jitter · mix wobble · named event · elite chance
        </div>
        <div
          style={{
            borderTop: `1px solid ${C.ring}`,
            marginTop: 30,
            paddingTop: 24,
            ...ledeStyle,
            fontSize: 25,
          }}
        >
          hidden until it happens, public after. Bounds keep the scorecard
          meaningful; the panel owns the feel.
        </div>
      </div>
    </div>
    <Footer />
  </div>
);

// ---- Page 11 -----------------------------------------------------------------

const Oracle: Page = () => (
  <div style={base}>
    <Head
      kicker="decide nodes"
      title="the oracle is a queue, not a call"
      lede="noul, choice, score. The module writes a private job; htd-server is the only executor."
    />
    <div style={{ display: 'flex', gap: 28, height: 510, marginTop: 54 }}>
      <div style={{ ...plateStyle, flex: 1, padding: 28 }}>
        <div style={{ ...plateStyle, height: 76, padding: 16 }}>
          <div style={labelStyle}>decide.* — 40 ticks</div>
          <div style={{ ...ledeStyle, fontSize: 24, marginTop: 4 }}>
            inputs become the state string; instructions are node config
          </div>
        </div>
        <div style={{ textAlign: 'center', fontSize: 34, color: C.amberDeep }}>↓</div>
        <div style={{ ...plateStyle, height: 76, padding: 16 }}>
          <div style={labelStyle}>decide_requests — private</div>
          <div style={{ ...ledeStyle, fontSize: 24, marginTop: 4 }}>
            digest · state · question · requested_at
          </div>
        </div>
        <div style={{ textAlign: 'center', fontSize: 34, color: C.amberDeep }}>↓</div>
        <div style={{ ...plateStyle, height: 76, padding: 16 }}>
          <div style={labelStyle}>htd-server — /call pending_jobs</div>
          <div style={{ ...ledeStyle, fontSize: 24, marginTop: 4 }}>
            claims the system role by deposited token, then calls the gateway
          </div>
        </div>
        <div style={{ textAlign: 'center', fontSize: 34, color: C.amberDeep }}>↓</div>
        <div style={{ ...plateStyle, height: 76, padding: 16 }}>
          <div style={labelStyle}>decide_answers — public</div>
          <div style={{ ...ledeStyle, fontSize: 24, marginTop: 4 }}>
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

// ---- Page 12 -----------------------------------------------------------------

const Degraded: Page = () => (
  <div style={base}>
    <Head
      kicker="degraded mode"
      title="degraded is a valid state"
      lede="When the oracle cannot answer, the node draws from the hidden stream and the world says so."
    />
    <div style={{ display: 'flex', gap: 24, height: 450, marginTop: 58 }}>
      <div style={{ ...plateStyle, width: 560, padding: 30 }}>
        <div style={labelStyle}>board status — world row</div>
        <div
          style={{
            marginTop: 26,
            border: `1px solid ${C.danger}`,
            color: C.danger,
            padding: '20px 24px',
            fontSize: 30,
            letterSpacing: '0.08em',
          }}
        >
          oracle degraded · fallback draws
        </div>
        <div style={{ ...ledeStyle, fontSize: 26, marginTop: 28 }}>
          any fallback ingestion raises the bit. only a jev answer clears it.
        </div>
      </div>
      <div style={{ ...plateStyle, flex: 1, padding: 30 }}>
        <div style={labelStyle}>answer row</div>
        <div style={{ ...ledeStyle, fontSize: 27, marginTop: 20 }}>
          source: fallback
          <br />
          model: stream
          <br />
          answer: true
        </div>
        <div style={{ ...labelStyle, marginTop: 34 }}>editor badge</div>
        <div
          style={{
            display: 'inline-block',
            marginTop: 14,
            border: `1px solid ${C.amberDim}`,
            color: 'var(--osd-accent)',
            padding: '8px 14px',
            fontSize: 22,
          }}
        >
          decide.noul · degraded
        </div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 40, maxWidth: 1600, color: C.muted }}>
      "jev not working is valid, the node just picks randomly, just add an
      indiciator somewhere for the user to know it's degraded." — the user,
      2026-11-26
    </p>
    <Footer />
  </div>
);

// ---- Page 13 -----------------------------------------------------------------

const Inventory: Page = () => (
  <div style={base}>
    <Head
      kicker="surface inventory"
      title="what the UI must show"
      lede="One signal per state. Every state has a place on the board or the field."
    />
    <div style={{ ...plateStyle, marginTop: 58, padding: 32 }}>
      <div style={{ display: 'flex', ...labelStyle, paddingBottom: 16, borderBottom: `1px solid ${C.ring}` }}>
        <span style={{ width: 380 }}>state</span>
        <span style={{ width: 500 }}>surface</span>
        <span style={{ flex: 1 }}>source</span>
      </div>
      <div style={{ display: 'flex', padding: '20px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>wave roll</span>
        <span style={{ width: 500 }}>split-flap cell + banner</span>
        <span style={{ flex: 1, color: C.muted }}>wave_states</span>
      </div>
      <div style={{ display: 'flex', padding: '20px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>program staged</span>
        <span style={{ width: 500 }}>roster LIVE / STAGED / IDLE</span>
        <span style={{ flex: 1, color: C.muted }}>modules</span>
      </div>
      <div style={{ display: 'flex', padding: '20px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>push refused</span>
        <span style={{ width: 500 }}>refusal toast with E_ code</span>
        <span style={{ flex: 1, color: C.muted }}>push response</span>
      </div>
      <div style={{ display: 'flex', padding: '20px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>wave lost</span>
        <span style={{ width: 500 }}>red flash across the field</span>
        <span style={{ flex: 1, color: C.muted }}>restart count</span>
      </div>
      <div style={{ display: 'flex', padding: '20px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>oracle degraded</span>
        <span style={{ width: 500 }}>board chip + editor badge</span>
        <span style={{ flex: 1, color: C.muted }}>world.oracle_degraded</span>
      </div>
      <div style={{ display: 'flex', padding: '20px 0', fontSize: 29 }}>
        <span style={{ width: 380, color: C.amber }}>reconnecting</span>
        <span style={{ width: 500 }}>veil: "the board holds"</span>
        <span style={{ flex: 1, color: C.muted }}>SDK lifecycle</span>
      </div>
    </div>
    <Footer />
  </div>
);

// ---- Page 14 -----------------------------------------------------------------

const Open: Page = () => (
  <div style={base}>
    <Head
      kicker="open sketches"
      title="what is not drawn yet"
      lede="These are named debts, not hidden ones. Each waits for its own ruling."
    />
    <div style={{ ...plateStyle, marginTop: 62, padding: 36 }}>
      <ul style={{ fontSize: 34, lineHeight: 1.75, paddingLeft: 44, margin: 0 }}>
        <li>play-mode auth: the gate exists, the mechanism does not</li>
        <li>content numbers: jitter bands, events, elites belong to the panel</li>
        <li>mobile: stage and board stack below 900px</li>
        <li>master tenancy: out of scope for this siege</li>
      </ul>
    </div>
    <div
      style={{
        fontFamily: 'var(--osd-font-display)',
        fontSize: 58,
        color: 'var(--osd-accent)',
        marginTop: 70,
        lineHeight: 1.15,
      }}
    >
      the tower holds the line while the world runs —
      <br />
      rewrite its modules to survive.
    </div>
    <Footer />
  </div>
);

export const meta: SlideMeta = {
  title: 'harness-td — design sketchbook',
  createdAt: '2026-11-26T07:12:16.002Z',
};

export default [
  Cover,
  Premise,
  Appliance,
  Spectate,
  Grammar,
  Rows,
  Override,
  Editor,
  Lifecycle,
  Waves,
  Oracle,
  Degraded,
  Inventory,
  Open,
] satisfies Page[];
