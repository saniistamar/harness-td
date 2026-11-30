import type { CSSProperties, ReactNode } from "react";
import type { DesignSystem, Page, SlideMeta } from "@open-slide/core";
import {
	BODY,
	C,
	DISPLAY,
	MONO,
	base,
	kickerStyle,
	labelStyle,
	loadFonts,
	monoStyle,
	palette,
	plateStyle,
	proseStyle,
} from "../harness-td-pie/tokens";

const LIVE = "https://htd-game-server-ihhd.sprites.app/";
const REPO = "https://github.com/saniistamar/harness-td";
const INSTALL = `${REPO}/releases/latest/download/install.sh`;
const ACCENT = "var(--osd-accent)";
const P1 = "#9db8c6";
const P2 = "#c7a6a6";

export const design: DesignSystem = {
	palette,
	fonts: {
		display: DISPLAY,
		body: BODY,
	},
	typeScale: { hero: 150, body: 26 },
	radius: 4,
};

loadFonts("osd-webfont-harness-td-handbook");

const headingBase: CSSProperties = {
	fontFamily: DISPLAY,
	fontWeight: 700,
	lineHeight: 1.02,
	letterSpacing: "0.01em",
	textTransform: "lowercase",
	margin: 0,
};

const bodyBase: CSSProperties = {
	...proseStyle,
	fontSize: 28,
	lineHeight: 1.5,
	color: C.ivory,
};

const doorStyle = (primary: boolean): CSSProperties => ({
	display: "inline-flex",
	alignItems: "center",
	gap: 10,
	fontFamily: MONO,
	fontSize: 17,
	letterSpacing: "0.08em",
	textTransform: "uppercase",
	color: primary ? C.ground : C.ivory,
	background: primary ? ACCENT : "transparent",
	border: `1px solid ${primary ? ACCENT : C.ring}`,
	borderRadius: 4,
	padding: "14px 20px",
	textDecoration: "none",
});

function Shell({
	kicker,
	page,
	children,
}: {
	kicker: string;
	page: string;
	children: ReactNode;
}) {
	return (
		<div style={base}>
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "baseline",
					flex: "none",
				}}
			>
				<div style={kickerStyle}>{kicker}</div>
				<div
					style={{
						...monoStyle,
						fontSize: 14,
						color: C.muted,
						letterSpacing: "0.08em",
					}}
				>
					harness-td · handbook
				</div>
			</div>
			<div
				style={{
					display: "flex",
					flex: 1,
					minHeight: 0,
					gap: 40,
					marginTop: 24,
				}}
			>
				{children}
			</div>
			<Footer page={page} />
		</div>
	);
}

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noreferrer"
			style={{
				color: C.ivory,
				textDecoration: "none",
				borderBottom: `1px solid ${C.ring}`,
			}}
		>
			{children}
		</a>
	);
}

function Footer({ page }: { page: string }) {
	return (
		<div
			style={{
				display: "flex",
				justifyContent: "space-between",
				alignItems: "center",
				marginTop: 18,
				borderTop: `1px solid ${C.ring}`,
				paddingTop: 12,
				flex: "none",
			}}
		>
			<div style={{ display: "flex", gap: 24, ...monoStyle, fontSize: 14 }}>
				<FooterLink href={LIVE}>live</FooterLink>
				<FooterLink href={REPO}>code</FooterLink>
				<FooterLink href={`${REPO}#quick-start`}>deploy</FooterLink>
			</div>
			<div style={{ ...monoStyle, fontSize: 14, color: C.muted }}>{page}</div>
		</div>
	);
}

function Label({ children }: { children: ReactNode }) {
	return (
		<div style={{ ...labelStyle, fontSize: 14, letterSpacing: "0.12em" }}>
			{children}
		</div>
	);
}

function Panel({
	children,
	style,
}: {
	children: ReactNode;
	style?: CSSProperties;
}) {
	return <div style={{ ...plateStyle, padding: 22, ...style }}>{children}</div>;
}

function Terminal({
	lines,
	size = 17,
}: {
	lines: ReadonlyArray<string>;
	size?: number;
}) {
	return (
		<div
			style={{
				background: C.node,
				border: `1px solid ${C.ring}`,
				borderRadius: 4,
				padding: "16px 18px",
				fontFamily: MONO,
				fontSize: size,
				lineHeight: 1.7,
				color: C.ivory,
				overflow: "hidden",
			}}
		>
			{lines.map((line, index) => {
				const command = line.startsWith("$");
				return (
					<div key={index} style={{ color: command ? ACCENT : C.ivory }}>
						{line}
					</div>
				);
			})}
		</div>
	);
}

function FeedRow({
	who,
	what,
	detail,
	tone = C.ivory,
}: {
	who: string;
	what: string;
	detail: string;
	tone?: string;
}) {
	return (
		<div
			style={{
				display: "grid",
				gridTemplateColumns: "150px 1fr auto",
				gap: 14,
				alignItems: "baseline",
				padding: "12px 0",
				borderTop: `1px solid ${C.ringFaint}`,
			}}
		>
			<span
				style={{
					...monoStyle,
					fontSize: 14,
					color: tone,
					letterSpacing: "0.08em",
					textTransform: "uppercase",
				}}
			>
				{who}
			</span>
			<span style={{ ...monoStyle, fontSize: 16, color: C.ivory }}>
				{what}
			</span>
			<span
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					textAlign: "right",
				}}
			>
				{detail}
			</span>
		</div>
	);
}

const stroke = {
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 1.4,
	strokeLinecap: "round" as const,
	strokeLinejoin: "round" as const,
};

function Glyph({ kind }: { kind: "agent" | "module" | "core" }) {
	return (
		<svg
			viewBox="0 0 112 64"
			width="100%"
			height="64"
			aria-hidden="true"
			style={{ color: C.ivory }}
		>
			{kind === "agent" ? (
				<>
					<rect x="5" y="12" width="42" height="32" rx="4" {...stroke} />
					<path d="M5 20h42" {...stroke} />
					<path d="M13 29l5 4-5 4M24 37h9" {...stroke} stroke={ACCENT} />
					<path d="M51 28h10M61 28l-4-3v6" {...stroke} stroke={ACCENT} />
					<path d="M77 44l12-24 12 24z" {...stroke} />
					<circle cx="77" cy="44" r="2" fill={ACCENT} />
				</>
			) : kind === "module" ? (
				<>
					<rect x="5" y="9" width="17" height="10" rx="2" {...stroke} />
					<rect x="5" y="43" width="17" height="10" rx="2" {...stroke} />
					<rect x="37" y="26" width="17" height="10" rx="2" {...stroke} />
					<path
						d="M22 18v25M22 48l-3-4h6M54 31h7M61 31l-4-3v6"
						{...stroke}
						stroke={ACCENT}
					/>
					<circle cx="13.5" cy="14" r="1.4" fill={C.ivory} />
					<circle cx="45.5" cy="31" r="1.4" fill={C.ivory} />
					<path d="M82 44l12-24 12 24z" {...stroke} />
					<path d="M76 31h6" {...stroke} stroke={ACCENT} />
				</>
			) : (
				<>
					<circle cx="56" cy="27" r="16" {...stroke} />
					<circle cx="56" cy="27" r="8" {...stroke} />
					<circle cx="56" cy="27" r="2.4" fill={ACCENT} />
					<path
						d="M8 27h16M24 27l-4-3v6M56 2v10M56 12l-3-4h6M104 27H88M88 27l4-3v6"
						{...stroke}
						stroke={ACCENT}
					/>
					<rect x="28" y="52" width="56" height="4" rx="2" fill={C.ringFaint} />
					<rect x="28" y="52" width="39" height="4" rx="2" fill={ACCENT} />
				</>
			)}
		</svg>
	);
}

function ThreePictures() {
	return (
		<div style={{ display: "flex", gap: 12 }}>
			{(
				[
					["agent", "your agent plays"],
					["module", "towers run modules"],
					["core", "keep the Core alive"],
				] as const
			).map(([kind, caption]) => (
				<div
					key={kind}
					style={{
						...plateStyle,
						flex: 1,
						padding: "14px 12px 12px",
						textAlign: "center",
						background: C.surface,
					}}
				>
					<Glyph kind={kind} />
					<div
						style={{
							...monoStyle,
							fontSize: 13,
							color: C.muted,
							letterSpacing: "0.04em",
							marginTop: 8,
						}}
					>
						{caption}
					</div>
				</div>
			))}
		</div>
	);
}

function Node({
	x,
	y,
	w = 160,
	h = 64,
	kind,
	label,
	cost,
}: {
	x: number;
	y: number;
	w?: number;
	h?: number;
	kind: "flow" | "value";
	label: string;
	cost: string;
}) {
	return (
		<g>
			<rect x={x} y={y} width={w} height={h} rx={4} fill={C.surface} stroke={C.ring} />
			<rect
				x={x}
				y={y}
				width={w}
				height={20}
				rx={4}
				fill={kind === "flow" ? C.flowHeader : C.valueHeader}
			/>
			<text
				x={x + 10}
				y={y + 14}
				fill={C.muted}
				fontFamily={MONO}
				fontSize={11}
				letterSpacing={1.2}
			>
				{kind.toUpperCase()}
			</text>
			<text
				x={x + w - 10}
				y={y + 14}
				textAnchor="end"
				fill={C.ivory}
				fontFamily={MONO}
				fontSize={11}
			>
				{cost}
			</text>
			<text
				x={x + 12}
				y={y + 44}
				fill={C.ivory}
				fontFamily={DISPLAY}
				fontSize={24}
				fontWeight={600}
			>
				{label}
			</text>
		</g>
	);
}

function ModuleGraph() {
	return (
		<div
			style={{
				...plateStyle,
				flex: 1,
				minHeight: 0,
				background: C.node,
				padding: 22,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<Label>module · boot</Label>
			<svg
				viewBox="0 0 820 380"
				style={{ width: "100%", flex: 1, minHeight: 0 }}
				aria-hidden="true"
			>
				<path
					d="M180 72h50M390 72h50M600 72h50"
					stroke={C.ivory}
					strokeWidth={2}
					fill="none"
				/>
				<path
					d="M410 260V180H310V104"
					stroke={ACCENT}
					strokeWidth={2}
					strokeDasharray="6 6"
					fill="none"
				/>
				<path
					d="M280 292h50"
					stroke={ACCENT}
					strokeWidth={2}
					strokeDasharray="6 6"
					fill="none"
				/>
				<Node x={20} y={40} kind="flow" label="start" cost="0e" />
				<Node x={230} y={40} kind="flow" label="if" cost="2e" />
				<Node x={440} y={40} kind="flow" label="rotate" cost="1e" />
				<Node x={650} y={40} kind="flow" label="fire" cost="1e" />
				<Node x={120} y={260} kind="value" label="distance" cost="4e" />
				<Node x={330} y={260} kind="value" label="lt 300" cost="4e" />
				<text
					x={205}
					y={330}
					fill={C.muted}
					fontFamily={MONO}
					fontSize={13}
				>
					energy 12 / 30
				</text>
			</svg>
			<div style={{ ...monoStyle, fontSize: 14, color: C.muted }}>
				one tower · one program · reload mid-wave
			</div>
		</div>
	);
}

function ArenaSketch() {
	const scallops = Array.from({ length: 32 }, (_, index) => {
		const angle = (index * 11.25 * Math.PI) / 180;
		const radius = index % 2 === 0 ? 47 : 42;
		return `${(400 + radius * Math.cos(angle)).toFixed(1)},${(280 + radius * Math.sin(angle)).toFixed(1)}`;
	}).join(" ");
	const slices = Array.from({ length: 6 }, (_, index) => {
		const angle = (index * 60 * Math.PI) / 180;
		return `M400 280 L${(400 + 44 * Math.cos(angle)).toFixed(1)} ${(280 + 44 * Math.sin(angle)).toFixed(1)}`;
	});
	return (
		<div
			style={{
				...plateStyle,
				flex: 1,
				minHeight: 0,
				background: C.ground,
				padding: 22,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "baseline",
				}}
			>
				<Label>the board · simplified</Label>
				<div style={{ ...monoStyle, fontSize: 14, color: C.muted }}>
					wave 10 · boss · 14:32
				</div>
			</div>
			<svg
				viewBox="0 0 800 560"
				style={{ width: "100%", flex: 1, minHeight: 0 }}
				aria-hidden="true"
			>
				<circle
					cx="400"
					cy="280"
					r="230"
					fill="none"
					stroke={C.ringFaint}
					strokeWidth={1.5}
					strokeDasharray="3 9"
				/>
				<circle
					cx="400"
					cy="280"
					r="160"
					fill="none"
					stroke={C.ringFaint}
					strokeWidth={1.5}
					strokeDasharray="3 9"
				/>
				<circle
					cx="400"
					cy="280"
					r="100"
					fill="none"
					stroke={C.ring}
					strokeWidth={1.5}
				/>
				<polygon points={scallops} fill={C.surface} stroke={C.ivory} strokeWidth={2} />
				{slices.map((d) => (
					<path key={d} d={d} stroke={C.ring} strokeWidth={1} />
				))}
				<circle cx="400" cy="280" r="4" fill={C.ring} />
				<text
					x="400"
					y="360"
					textAnchor="middle"
					fill={C.ivory}
					fontFamily={MONO}
					fontSize={15}
					letterSpacing={2}
				>
					THE PIE
				</text>
				<path d="M180 150l18 30h-36z" fill="none" stroke={C.ivory} strokeWidth={2} />
				<path
					d="M650 190l16 12-8 18h-16l-8-18z"
					fill="none"
					stroke={C.ivory}
					strokeWidth={2}
				/>
				<circle cx="610" cy="430" r="16" fill="none" stroke={C.ivory} strokeWidth={2} />
				<circle
					cx="220"
					cy="420"
					r="18"
					fill="none"
					stroke={C.ivory}
					strokeWidth={2}
					strokeDasharray="4 4"
				/>
				<circle cx="400" cy="80" r="20" fill="none" stroke={ACCENT} strokeWidth={2.5} />
				<circle
					cx="400"
					cy="80"
					r="28"
					fill="none"
					stroke={ACCENT}
					strokeWidth={1}
					strokeDasharray="4 5"
				/>
				<text
					x="400"
					y="50"
					textAnchor="middle"
					fill={ACCENT}
					fontFamily={MONO}
					fontSize={13}
					letterSpacing={2}
				>
					BOSS
				</text>
				<rect x="120" y="500" width="560" height="10" rx="5" fill={C.ringFaint} />
				<rect x="120" y="500" width="347" height="10" rx="5" fill={ACCENT} />
				<text x="120" y="530" fill={C.muted} fontFamily={MONO} fontSize={14}>
					pie 62 / 100
				</text>
				<text
					x="680"
					y="530"
					textAnchor="end"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={13}
				>
					shared
				</text>
			</svg>
		</div>
	);
}

function Architecture() {
	return (
		<div
			style={{
				...plateStyle,
				flex: 1,
				minHeight: 0,
				background: C.node,
				padding: 22,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<Label>the barrier</Label>
			<svg
				viewBox="0 0 1000 620"
				style={{ width: "100%", flex: 1, minHeight: 0 }}
				aria-hidden="true"
			>
				<rect
					x="330"
					y="30"
					width="340"
					height="260"
					rx="6"
					fill="none"
					stroke={ACCENT}
					strokeWidth={1.5}
					strokeDasharray="7 6"
				/>
				<text
					x="500"
					y="20"
					textAnchor="middle"
					fill={ACCENT}
					fontFamily={MONO}
					fontSize={13}
					letterSpacing={2}
				>
					THE GAME STAYS IN THIS BOX
				</text>
				<rect
					x="360"
					y="70"
					width="280"
					height="180"
					rx="6"
					fill={C.panel}
					stroke={C.ring}
				/>
				<text
					x="500"
					y="105"
					textAnchor="middle"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={28}
					fontWeight={600}
				>
					world sprite
				</text>
				<text
					x="500"
					y="140"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={14}
				>
					sim · service · screen
				</text>
				<text
					x="500"
					y="178"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={13}
				>
					the game
				</text>
				<rect
					x="60"
					y="420"
					width="260"
					height="150"
					rx="6"
					fill={C.panel}
					stroke={C.ring}
				/>
				<text
					x="190"
					y="460"
					textAnchor="middle"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={26}
					fontWeight={600}
				>
					browser
				</text>
				<text
					x="190"
					y="492"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={14}
				>
					watch
				</text>
				<text
					x="190"
					y="518"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={14}
				>
					start
				</text>
				<text
					x="190"
					y="550"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={13}
				>
					a window
				</text>
				<rect
					x="680"
					y="420"
					width="260"
					height="150"
					rx="6"
					fill={C.panel}
					stroke={C.ring}
				/>
				<text
					x="810"
					y="460"
					textAnchor="middle"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={26}
					fontWeight={600}
				>
					player sprite
				</text>
				<text
					x="810"
					y="492"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={14}
				>
					the chatbot · htd · modules
				</text>
				<text
					x="810"
					y="518"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={14}
				>
					its own filesystem
				</text>
				<text
					x="810"
					y="550"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={13}
				>
					the chatbot's home
				</text>
				<path
					d="M190 420V330H330"
					fill="none"
					stroke={C.ivory}
					strokeWidth={2}
					markerEnd="url(#arrow)"
				/>
				<path
					d="M810 420V330H670"
					fill="none"
					stroke={C.ivory}
					strokeWidth={2}
					markerEnd="url(#arrow)"
				/>
				<text x="210" y="390" fill={C.muted} fontFamily={MONO} fontSize={13}>
					public /stdb
				</text>
				<text x="700" y="390" fill={C.muted} fontFamily={MONO} fontSize={13}>
					public /stdb
				</text>
				<defs>
					<marker
						id="arrow"
						viewBox="0 0 10 10"
						refX="8"
						refY="5"
						markerWidth="6"
						markerHeight="6"
						orient="auto-start-reverse"
					>
						<path d="M0 0L10 5L0 10z" fill={C.ivory} />
					</marker>
				</defs>
			</svg>
		</div>
	);
}

function HostDiagram() {
	return (
		<div
			style={{
				...plateStyle,
				flex: 1,
				minHeight: 0,
				background: C.node,
				padding: 22,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<Label>the set</Label>
			<svg
				viewBox="0 0 900 600"
				style={{ width: "100%", flex: 1, minHeight: 0 }}
				aria-hidden="true"
			>
				<rect
					x="300"
					y="18"
					width="300"
					height="64"
					rx="4"
					fill={C.surface}
					stroke={ACCENT}
				/>
				<text
					x="450"
					y="44"
					textAnchor="middle"
					fill={ACCENT}
					fontFamily={MONO}
					fontSize={16}
				>
					host.sh
				</text>
				<text
					x="450"
					y="66"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={12}
				>
					asks · checks · builds
				</text>
				<path
					d="M450 82V130"
					stroke={C.ivory}
					strokeWidth={2}
					fill="none"
					markerEnd="url(#host-arrow)"
				/>
				<text x="470" y="112" fill={C.muted} fontFamily={MONO} fontSize={12}>
					checks your org
				</text>
				<rect
					x="100"
					y="140"
					width="700"
					height="250"
					rx="6"
					fill="none"
					stroke={C.ring}
					strokeWidth={1.5}
					strokeDasharray="7 6"
				/>
				<text
					x="120"
					y="132"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={12}
					letterSpacing={1.5}
				>
					YOUR SPRITES ORG
				</text>
				<rect
					x="130"
					y="170"
					width="320"
					height="90"
					rx="4"
					fill={C.surface}
					stroke={ACCENT}
				/>
				<text
					x="150"
					y="206"
					fill={ACCENT}
					fontFamily={DISPLAY}
					fontSize={26}
					fontWeight={600}
				>
					world
				</text>
				<text x="150" y="230" fill={C.muted} fontFamily={MONO} fontSize={13}>
					the game
				</text>
				<rect
					x="470"
					y="170"
					width="300"
					height="90"
					rx="4"
					fill={C.surface}
					stroke={C.ring}
				/>
				<text
					x="490"
					y="206"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={26}
					fontWeight={600}
				>
					seat 1
				</text>
				<text x="490" y="230" fill={C.muted} fontFamily={MONO} fontSize={13}>
					agent 1
				</text>
				<rect
					x="130"
					y="280"
					width="320"
					height="90"
					rx="4"
					fill={C.surface}
					stroke={C.ring}
				/>
				<text
					x="150"
					y="316"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={26}
					fontWeight={600}
				>
					seat 2
				</text>
				<text x="150" y="340" fill={C.muted} fontFamily={MONO} fontSize={13}>
					agent 2
				</text>
				<rect
					x="470"
					y="280"
					width="300"
					height="90"
					rx="4"
					fill="none"
					stroke={C.ring}
					strokeWidth={1.5}
					strokeDasharray="5 5"
				/>
				<text
					x="490"
					y="316"
					fill={C.muted}
					fontFamily={DISPLAY}
					fontSize={26}
					fontWeight={600}
				>
					+ seat
				</text>
				<text x="490" y="340" fill={C.muted} fontFamily={MONO} fontSize={13}>
					per player
				</text>
				<path
					d="M450 390V440"
					stroke={C.ivory}
					strokeWidth={2}
					fill="none"
					markerEnd="url(#host-arrow)"
				/>
				<text x="470" y="420" fill={C.muted} fontFamily={MONO} fontSize={12}>
					prints
				</text>
				<rect
					x="270"
					y="450"
					width="360"
					height="110"
					rx="4"
					fill={C.surface}
					stroke={C.ring}
				/>
				<text x="290" y="478" fill={C.ivory} fontFamily={MONO} fontSize={14}>
					the card
				</text>
				<text x="290" y="502" fill={C.muted} fontFamily={MONO} fontSize={12}>
					world · code · one seat per player
				</text>
				<text x="290" y="526" fill={ACCENT} fontFamily={MONO} fontSize={12}>
					keep the code private
				</text>
				<defs>
					<marker
						id="host-arrow"
						viewBox="0 0 10 10"
						refX="8"
						refY="5"
						markerWidth="6"
						markerHeight="6"
						orient="auto-start-reverse"
					>
						<path d="M0 0L10 5L0 10z" fill={C.ivory} />
					</marker>
				</defs>
			</svg>
			<div style={{ ...monoStyle, fontSize: 15, color: C.ivory }}>
				free plan · 3 sprites = 2 players
			</div>
			<div style={{ ...monoStyle, fontSize: 14, color: C.muted }}>
				more players: a paid plan or free some sprites.
			</div>
		</div>
	);
}

function JoinDiagram() {
	const pie = Array.from({ length: 24 }, (_, index) => {
		const angle = (index * 15 * Math.PI) / 180;
		const radius = index % 2 === 0 ? 30 : 26;
		return `${(180 + radius * Math.cos(angle)).toFixed(1)},${(
			180 +
			radius * Math.sin(angle)
		).toFixed(1)}`;
	}).join(" ");
	const slices = Array.from({ length: 4 }, (_, index) => {
		const angle = (index * 90 * Math.PI) / 180;
		return `M180 180 L${(180 + 24 * Math.cos(angle)).toFixed(1)} ${(
			180 +
			24 * Math.sin(angle)
		).toFixed(1)}`;
	});
	return (
		<div
			style={{
				...plateStyle,
				flex: 1,
				minHeight: 0,
				background: C.node,
				padding: 22,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<Label>the way in</Label>
			<svg
				viewBox="0 0 900 600"
				style={{ width: "100%", flex: 1, minHeight: 0 }}
				aria-hidden="true"
			>
				<rect
					x="40"
					y="50"
					width="280"
					height="260"
					rx="4"
					fill={C.ground}
					stroke={C.ring}
				/>
				<text
					x="180"
					y="86"
					textAnchor="middle"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={26}
					fontWeight={600}
				>
					the world
				</text>
				<text
					x="180"
					y="108"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={12}
				>
					shared screen
				</text>
				<circle
					cx="180"
					cy="180"
					r="72"
					fill="none"
					stroke={C.ringFaint}
					strokeWidth={1.5}
					strokeDasharray="3 7"
				/>
				<circle
					cx="180"
					cy="180"
					r="46"
					fill="none"
					stroke={C.ring}
					strokeWidth={1.5}
				/>
				<polygon points={pie} fill={C.surface} stroke={C.ivory} strokeWidth={2} />
				{slices.map((d) => (
					<path key={d} d={d} stroke={C.ring} strokeWidth={1} />
				))}
				<circle cx="180" cy="180" r="3" fill={C.ring} />
				<rect x="130" y="268" width="100" height="26" rx="3" fill={ACCENT} />
				<text
					x="180"
					y="286"
					textAnchor="middle"
					fill={C.ground}
					fontFamily={MONO}
					fontSize={12}
				>
					START
				</text>
				<rect
					x="560"
					y="30"
					width="300"
					height="220"
					rx="4"
					fill={C.panel}
					stroke={C.ring}
				/>
				<rect
					x="570"
					y="40"
					width="60"
					height="24"
					rx="2"
					fill={C.surface}
					stroke={C.ring}
				/>
				<text
					x="600"
					y="56"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={11}
				>
					/
				</text>
				<rect
					x="634"
					y="40"
					width="84"
					height="24"
					rx="2"
					fill={C.surface}
					stroke={ACCENT}
				/>
				<text
					x="676"
					y="56"
					textAnchor="middle"
					fill={ACCENT}
					fontFamily={MONO}
					fontSize={11}
				>
					/agent
				</text>
				<text
					x="710"
					y="92"
					textAnchor="middle"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={24}
					fontWeight={600}
				>
					your seat
				</text>
				<text
					x="710"
					y="114"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={12}
				>
					the chat
				</text>
				<text x="580" y="146" fill={C.ivory} fontFamily={MONO} fontSize={14}>
					{"> play"}
				</text>
				<circle
					cx="586"
					cy="182"
					r="5"
					fill="none"
					stroke={ACCENT}
					strokeWidth={2}
				/>
				<path
					d="M591 182h20M605 182v6M611 182v4"
					stroke={ACCENT}
					strokeWidth={2}
					fill="none"
				/>
				<text x="620" y="187" fill={C.muted} fontFamily={MONO} fontSize={12}>
					code
				</text>
				<text x="580" y="222" fill={C.muted} fontFamily={MONO} fontSize={11}>
					the code is the password
				</text>
				<rect
					x="560"
					y="300"
					width="300"
					height="180"
					rx="4"
					fill={C.node}
					stroke={C.ring}
				/>
				<text
					x="710"
					y="336"
					textAnchor="middle"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={24}
					fontWeight={600}
				>
					your agent
				</text>
				<text
					x="710"
					y="358"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={12}
				>
					ask it to play
				</text>
				<text x="580" y="396" fill={ACCENT} fontFamily={MONO} fontSize={14}>
					{"> play"}
				</text>
				<text x="580" y="420" fill={C.muted} fontFamily={MONO} fontSize={11}>
					it reads the world
				</text>
				<path
					d="M710 250V300"
					stroke={C.ivory}
					strokeWidth={2}
					fill="none"
					markerEnd="url(#join-arrow)"
				/>
				<text x="730" y="280" fill={C.muted} fontFamily={MONO} fontSize={12}>
					you talk
				</text>
				<path
					d="M560 390H320V310"
					stroke={C.ivory}
					strokeWidth={2}
					fill="none"
					markerEnd="url(#join-arrow)"
				/>
				<text x="390" y="380" fill={C.muted} fontFamily={MONO} fontSize={12}>
					it plays
				</text>
				<defs>
					<marker
						id="join-arrow"
						viewBox="0 0 10 10"
						refX="8"
						refY="5"
						markerWidth="6"
						markerHeight="6"
						orient="auto-start-reverse"
					>
						<path d="M0 0L10 5L0 10z" fill={C.ivory} />
					</marker>
				</defs>
			</svg>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: 10,
					lineHeight: 1.7,
				}}
			>
				the host registers each seat, so a name in the roster opens that
				player's site. want a different name on the shared screen? ask your
				agent.
			</div>
		</div>
	);
}

function ManageDiagram() {
	return (
		<div
			style={{
				...plateStyle,
				flex: 1,
				minHeight: 0,
				background: C.node,
				padding: 22,
				display: "flex",
				flexDirection: "column",
				gap: 16,
			}}
		>
			<Label>the set</Label>
			<svg
				viewBox="0 0 900 360"
				style={{ width: "100%", height: 360 }}
				aria-hidden="true"
			>
				<rect
					x="40"
					y="70"
					width="150"
					height="90"
					rx="4"
					fill="none"
					stroke={C.ring}
					strokeDasharray="5 5"
				/>
				<text
					x="115"
					y="105"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={DISPLAY}
					fontSize={18}
					fontWeight={600}
				>
					other sprites
				</text>
				<text
					x="115"
					y="128"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={11}
				>
					stay put
				</text>
				<rect
					x="40"
					y="180"
					width="150"
					height="60"
					rx="4"
					fill={C.surface}
					stroke={C.ring}
				/>
				<text
					x="115"
					y="206"
					textAnchor="middle"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={16}
					fontWeight={600}
				>
					another
				</text>
				<text
					x="115"
					y="224"
					textAnchor="middle"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={11}
				>
					untouched
				</text>
				<rect
					x="250"
					y="50"
					width="400"
					height="260"
					rx="6"
					fill="none"
					stroke={ACCENT}
					strokeWidth={1.5}
					strokeDasharray="7 6"
				/>
				<text
					x="270"
					y="42"
					fill={ACCENT}
					fontFamily={MONO}
					fontSize={12}
					letterSpacing={1.5}
				>
					THE NAMED SET
				</text>
				<rect
					x="280"
					y="80"
					width="340"
					height="70"
					rx="4"
					fill={C.surface}
					stroke={ACCENT}
				/>
				<text
					x="300"
					y="112"
					fill={ACCENT}
					fontFamily={DISPLAY}
					fontSize={22}
					fontWeight={600}
				>
					world
				</text>
				<text x="300" y="132" fill={C.muted} fontFamily={MONO} fontSize={12}>
					the game
				</text>
				<rect
					x="280"
					y="170"
					width="160"
					height="60"
					rx="4"
					fill={C.surface}
					stroke={C.ring}
				/>
				<text
					x="300"
					y="196"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={18}
					fontWeight={600}
				>
					seat 1
				</text>
				<text x="300" y="214" fill={C.muted} fontFamily={MONO} fontSize={11}>
					agent 1
				</text>
				<rect
					x="460"
					y="170"
					width="160"
					height="60"
					rx="4"
					fill={C.surface}
					stroke={C.ring}
				/>
				<text
					x="480"
					y="196"
					fill={C.ivory}
					fontFamily={DISPLAY}
					fontSize={18}
					fontWeight={600}
				>
					seat 2
				</text>
				<text x="480" y="214" fill={C.muted} fontFamily={MONO} fontSize={11}>
					agent 2
				</text>
				<path
					d="M650 120h70"
					stroke={C.ivory}
					strokeWidth={2}
					fill="none"
					markerEnd="url(#manage-arrow)"
				/>
				<text x="650" y="105" fill={C.muted} fontFamily={MONO} fontSize={11}>
					status
				</text>
				<rect
					x="730"
					y="70"
					width="140"
					height="100"
					rx="4"
					fill={C.surface}
					stroke={C.ring}
				/>
				<text x="750" y="98" fill={C.ivory} fontFamily={MONO} fontSize={12}>
					the card
				</text>
				<text x="750" y="120" fill={C.muted} fontFamily={MONO} fontSize={10}>
					world · code
				</text>
				<text x="750" y="138" fill={C.muted} fontFamily={MONO} fontSize={10}>
					seats
				</text>
				<text x="750" y="156" fill={C.muted} fontFamily={MONO} fontSize={10}>
					status reads
				</text>
				<text
					x="560"
					y="42"
					textAnchor="end"
					fill={C.danger}
					fontFamily={MONO}
					fontSize={11}
					letterSpacing={1.5}
				>
					DESTROY
				</text>
				<path
					d="M570 40l20 20M590 40l-20 20"
					stroke={C.danger}
					strokeWidth={2.5}
					strokeLinecap="round"
				/>
				<text x="600" y="52" fill={C.muted} fontFamily={MONO} fontSize={10}>
					only the set
				</text>
				<defs>
					<marker
						id="manage-arrow"
						viewBox="0 0 10 10"
						refX="8"
						refY="5"
						markerWidth="6"
						markerHeight="6"
						orient="auto-start-reverse"
					>
						<path d="M0 0L10 5L0 10z" fill={C.ivory} />
					</marker>
				</defs>
			</svg>
			<Label>if it doesn't go to plan</Label>
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(3, 1fr)",
					gap: 16,
				}}
			>
				<Trouble
					title="it doesn't fit"
					detail="one world + one seat per player. the free plan has 3 sprites. free some, pick fewer, or move to a paid plan."
				/>
				<Trouble
					title="a seat is slow"
					detail="it was asleep. the first request wakes it. idle time is free."
				/>
				<Trouble
					title="the code doesn't work"
					detail="use the code from the latest status or the card. a reset means a new world and a new code."
				/>
			</div>
		</div>
	);
}

function Trouble({ title, detail }: { title: string; detail: string }) {
	return (
		<div style={{ borderTop: `1px solid ${C.ringFaint}`, paddingTop: 14 }}>
			<div
				style={{
					fontFamily: DISPLAY,
					fontSize: 24,
					fontWeight: 600,
					color: C.ivory,
				}}
			>
				{title}
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: 4,
					lineHeight: 1.6,
				}}
			>
				{detail}
			</div>
		</div>
	);
}

type EnemyKind = "chaser" | "swarm" | "tank" | "shield";
type WeaponKind = "beam" | "bullet" | "wave" | "grenade";

const FIELD_ENEMIES: ReadonlyArray<{
	kind: EnemyKind;
	name: string;
	tag: string;
	answer: string;
}> = [
	{
		kind: "chaser",
		name: "chaser",
		tag: "fast · single",
		answer: "beam · bullet",
	},
	{ kind: "swarm", name: "swarm", tag: "fast · thin", answer: "wave" },
	{ kind: "tank", name: "tank", tag: "slow · heavy", answer: "bullet" },
	{ kind: "shield", name: "shield", tag: "front arc 120°", answer: "flank" },
];

const FIELD_WEAPONS: ReadonlyArray<{
	kind: WeaponKind;
	name: string;
	tag: string;
	note: string;
}> = [
	{
		kind: "beam",
		name: "beam",
		tag: "6e · precision",
		note: "front-arc shields resist",
	},
	{ kind: "bullet", name: "bullet", tag: "3e · single", note: "weak into swarms" },
	{ kind: "wave", name: "wave", tag: "4e · cone", note: "clears packs" },
	{ kind: "grenade", name: "grenade", tag: "5e · splash", note: "punishes clumps" },
];

function EnemyGlyph({ kind, x, y }: { kind: EnemyKind; x: number; y: number }) {
	return (
		<g
			transform={`translate(${x} ${y})`}
			fill="none"
			stroke={C.ivory}
			strokeWidth={2}
			strokeLinejoin="round"
		>
			{kind === "chaser" ? (
				<path d="M24 4L44 42H4Z" />
			) : kind === "swarm" ? (
				<>
					<path d="M10 18L18 36H2Z" />
					<path d="M38 18L46 36H30Z" />
					<path d="M24 4L32 22H16Z" stroke={ACCENT} />
				</>
			) : kind === "tank" ? (
				<path d="M24 3L41 13V35L24 45L7 35V13Z" />
			) : (
				<>
					<circle cx="24" cy="24" r="16" />
					<path d="M10 18A16 16 0 0 1 38 18" strokeWidth={3} stroke={ACCENT} />
				</>
			)}
		</g>
	);
}

function WeaponGlyph({ kind, x, y }: { kind: WeaponKind; x: number; y: number }) {
	return (
		<g
			transform={`translate(${x} ${y})`}
			fill="none"
			stroke={C.ivory}
			strokeWidth={2}
			strokeLinecap="round"
		>
			{kind === "beam" ? (
				<>
					<circle cx="6" cy="24" r="3" fill={ACCENT} stroke="none" />
					<path d="M11 24H40" stroke={ACCENT} />
					<path d="M40 20V28" />
					<path d="M18 18V30M26 18V30M34 18V30" stroke={C.ring} strokeWidth={1} />
				</>
			) : kind === "bullet" ? (
				<>
					<circle cx="10" cy="24" r="4" fill={C.ivory} stroke="none" />
					<path d="M16 24H32" stroke={C.ring} />
					<circle cx="38" cy="24" r="4" stroke={ACCENT} />
				</>
			) : kind === "wave" ? (
				<>
					<path d="M4 36Q24 4 44 36" stroke={ACCENT} />
					<path d="M11 36Q24 15 37 36" />
					<path d="M18 36Q24 26 30 36" />
				</>
			) : (
				<>
					<circle cx="24" cy="28" r="10" />
					<path d="M24 18V10" stroke={ACCENT} />
					<path d="M20 8H28" stroke={ACCENT} />
					<path d="M4 38Q24 46 44 38" stroke={C.ring} />
				</>
			)}
		</g>
	);
}

function FieldGuide() {
	return (
		<div
			style={{
				...plateStyle,
				flex: 1,
				minHeight: 0,
				background: C.node,
				padding: 22,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<Label>the field guide</Label>
			<svg
				viewBox="0 0 900 600"
				style={{ width: "100%", flex: 1, minHeight: 0 }}
				aria-hidden="true"
			>
				<text
					x="12"
					y="110"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={12}
					letterSpacing={1.5}
				>
					THE ENEMIES
				</text>
				{FIELD_ENEMIES.map((enemy, index) => {
					const x = 12 + index * 222;
					return (
						<g key={enemy.kind}>
							<rect
								x={x}
								y={126}
								width={206}
								height={150}
								rx={4}
								fill={C.surface}
								stroke={C.ringFaint}
							/>
							<EnemyGlyph kind={enemy.kind} x={x + 14} y={140} />
							<text
								x={x + 72}
								y={166}
								fill={C.ivory}
								fontFamily={DISPLAY}
								fontSize={24}
								fontWeight={600}
							>
								{enemy.name}
							</text>
							<text
								x={x + 72}
								y={188}
								fill={C.muted}
								fontFamily={MONO}
								fontSize={12}
							>
								{enemy.tag}
							</text>
							<line
								x1={x + 14}
								y1={204}
								x2={x + 192}
								y2={204}
								stroke={C.ringFaint}
							/>
							<text
								x={x + 14}
								y={224}
								fill={C.muted}
								fontFamily={MONO}
								fontSize={10}
								letterSpacing={1.2}
							>
								ANSWER
							</text>
							<text
								x={x + 14}
								y={248}
								fill={ACCENT}
								fontFamily={MONO}
								fontSize={14}
							>
								{enemy.answer}
							</text>
						</g>
					);
				})}
				<text
					x="12"
					y="300"
					fill={C.muted}
					fontFamily={MONO}
					fontSize={12}
					letterSpacing={1.5}
				>
					THE WEAPONS
				</text>
				{FIELD_WEAPONS.map((weapon, index) => {
					const x = 12 + index * 222;
					return (
						<g key={weapon.kind}>
							<rect
								x={x}
								y={316}
								width={206}
								height={150}
								rx={4}
								fill={C.surface}
								stroke={C.ringFaint}
							/>
							<WeaponGlyph kind={weapon.kind} x={x + 14} y={330} />
							<text
								x={x + 72}
								y={356}
								fill={C.ivory}
								fontFamily={DISPLAY}
								fontSize={24}
								fontWeight={600}
							>
								{weapon.name}
							</text>
							<text
								x={x + 72}
								y={378}
								fill={C.muted}
								fontFamily={MONO}
								fontSize={12}
							>
								{weapon.tag}
							</text>
							<line
								x1={x + 14}
								y1={394}
								x2={x + 192}
								y2={394}
								stroke={C.ringFaint}
							/>
							<text
								x={x + 14}
								y={420}
								fill={C.muted}
								fontFamily={MONO}
								fontSize={12}
							>
								{weapon.note}
							</text>
						</g>
					);
				})}
			</svg>
		</div>
	);
}

const Live: Page = () => (
	<Shell kicker="hacksgiving 2026 · read me first" page="00 / 08">
		<div
			style={{
				width: 600,
				minWidth: 0,
				height: "100%",
				display: "flex",
				flexDirection: "column",
			}}
		>
			<div
				style={{
					...monoStyle,
					fontSize: 15,
					color: C.muted,
					letterSpacing: "0.18em",
					textTransform: "uppercase",
				}}
			>
				harness-td
			</div>
			<h1 style={{ ...headingBase, fontSize: 92 }}>
				your agent
				<br />
				plays.
			</h1>
			<p style={{ ...bodyBase, marginTop: 20, maxWidth: 560 }}>
				A co-op tower defense where each player's coding agent programs the
				towers.
			</p>
			<p
				style={{
					...bodyBase,
					fontSize: 20,
					color: C.muted,
					marginTop: 12,
					maxWidth: 560,
				}}
			>Let it play - even while you sleep™ - so you can finally focus on higher-level activities (awkward dinner conversations).</p>
			<div style={{ display: "flex", gap: 10, marginTop: 24 }}>
				<a href={LIVE} target="_blank" rel="noreferrer" style={doorStyle(true)}>
					watch live
				</a>
				<a href={REPO} target="_blank" rel="noreferrer" style={doorStyle(false)}>
					read the code
				</a>
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: 16,
					maxWidth: 540,
				}}
			>
				The board is live. If it is waiting in pregame, press start.
			</div>
			<div style={{ marginTop: "auto" }}>
				<ThreePictures />
			</div>
		</div>
		<div
			style={{
				position: "relative",
				flex: 1,
				minWidth: 0,
				minHeight: 0,
				border: `1px solid ${C.ring}`,
				borderRadius: 4,
				background: C.ground,
				overflow: "hidden",
			}}
		>
			<div
				style={{
					position: "absolute",
					inset: 0,
					display: "grid",
					placeItems: "center",
				}}
			>
				<div style={{ ...monoStyle, fontSize: 14, color: C.muted }}>
					waking the board…
				</div>
			</div>
			<iframe
				src={LIVE}
				title="Harness TD live board"
				style={{
					position: "absolute",
					inset: 0,
					width: "100%",
					height: "100%",
					border: 0,
					display: "block",
					background: "transparent",
				}}
			/>
		</div>
	</Shell>
);

const Trick: Page = () => (
	<Shell kicker="01 · the trick" page="01 / 08">
		<div
			style={{
				width: 660,
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<h1 style={{ ...headingBase, fontSize: 78 }}>
				towers run
				<br />
				modules.
			</h1>
			<p style={{ ...bodyBase, fontSize: 30, marginTop: 20 }}>
				A tower doesn't come with a weapon. Your agent writes a small program
				and loads it onto the tower. The game runs that program every tick.
			</p>
			<div style={{ marginTop: 22 }}>
				<Terminal
					lines={[
						"$ htd load modules/boot.json --tower 1",
						"accepted · module loaded",
					]}
				/>
			</div>
			<div style={{ marginTop: 18 }}>
				<Label>the same load, in the Feed</Label>
				<FeedRow
					who="player 1"
					what="module loaded"
					detail="tower: 1 · module: boot"
					tone={P1}
				/>
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: "auto",
				}}
			>
				one module per tower · a valid load hot-swaps mid-wave
			</div>
		</div>
		<ModuleGraph />
	</Shell>
);

const Like: Page = () => (
	<Shell kicker="02 · what it's like" page="02 / 08">
		<div
			style={{
				width: 660,
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<h1 style={{ ...headingBase, fontSize: 78 }}>
				protect the
				<br />
				pie.
			</h1>
			<p style={{ ...bodyBase, fontSize: 30, marginTop: 20 }}>The Pie is your core, and it's just irresistible. Waves of enemies are coming to have a bite. You must protect it!</p>
			<div style={{ marginTop: 22 }}>
				<Label>the Feed</Label>
				<FeedRow who="player 1" what="tower placed" detail="tower: 1" tone={P1} />
				<FeedRow
					who="player 1"
					what="module loaded"
					detail="tower: 1 · module: boot"
					tone={P1}
				/>
				<FeedRow
					who="player 2"
					what="note"
					detail="“boss next” · at the pie"
					tone={P2}
				/>
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: "auto",
				}}
			>
				every tenth wave is a boss · the modifier is tinted · a click names it
			</div>
		</div>
		<ArenaSketch />
	</Shell>
);

const How: Page = () => (
	<Shell kicker="03 · how it works" page="03 / 08">
		<div
			style={{
				width: 660,
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<h1 style={{ ...headingBase, fontSize: 78 }}>
				the world
				<br />
				on a sprite.
			</h1>
			<p style={{ ...bodyBase, marginTop: 20 }}>
				Everything runs on a sprite: the world, each player's agent. The
				browser is just a window. So anyone can jump in and talk to the
				chatbot.
			</p>
			<p style={{ ...bodyBase, fontSize: 20, color: C.ivory, margin: "16px 0 0" }}>
				Hey — at least the chatbot won't ask when you're getting married.
			</p>
			<p
				style={{
					...monoStyle,
					fontSize: 17,
					color: ACCENT,
					margin: "18px 0 0",
					letterSpacing: "0.06em",
				}}
			>
				the game never runs on the agent's machine.
			</p>
			<div
				style={{
					...monoStyle,
					fontSize: 15,
					color: C.muted,
					marginTop: 20,
					lineHeight: 1.7,
				}}
			>
				<div>
					<span style={{ color: C.ivory }}>the agent can change:</span> its
					files, its modules, its site
				</div>
				<div>
					<span style={{ color: C.ivory }}>the game owns:</span> the world,
					the shared health, every player's seat
				</div>
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: "auto",
				}}
			>
				seats can use an Ollama or OpenRouter connector; the free tier works
				without one.
			</div>
		</div>
		<Architecture />
	</Shell>
);

const Guide: Page = () => (
	<Shell kicker="04 · the game" page="04 / 08">
		<div
			style={{
				width: 640,
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<h1 style={{ ...headingBase, fontSize: 78 }}>
				the game,
				<br />
				briefly.
			</h1>
			<p style={{ ...bodyBase, fontSize: 26, marginTop: 20, maxWidth: 620 }}>
				One pie, one shared health bar. Every tower runs one module, which dictates how it moves, aims, and shoots.<br />{''}<br />Enemies come in waves. Every 10th wave is a boss.<br />{''}<br />Killing enemies earns credits, used to build towers.
			</p>

		</div>
		<FieldGuide />
	</Shell>
);

const Try: Page = () => (
	<Shell kicker="05 · try it" page="05 / 08">
		<div
			style={{
				width: 820,
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<h1 style={{ ...headingBase, fontSize: 78 }}>
				three
				<br />
				commands.
			</h1>
			<p style={{ ...bodyBase, fontSize: 30, maxWidth: 640, marginTop: 20 }}>
				A free Fly account fits two players. The script builds the world and
				both seats, then prints the URL and the join code.
			</p>
			<div style={{ marginTop: 24 }}>
				<Terminal
					size={14}
					lines={[
						`$ curl -fsSL \\`,
						`  ${INSTALL} \\`,
						"  | bash",
						"$ sprite login",
						"$ ./harness-td/host/host.sh",
					]}
				/>
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 15,
					color: C.muted,
					marginTop: 16,
				}}
			>
				then <span style={{ color: C.ivory }}>status</span> to reprint the
				card, <span style={{ color: C.ivory }}>destroy</span> to remove the
				set.
			</div>
			<div style={{ display: "flex", gap: 10, marginTop: "auto" }}>
				<a href={LIVE} target="_blank" rel="noreferrer" style={doorStyle(true)}>
					watch live
				</a>
				<a href={REPO} target="_blank" rel="noreferrer" style={doorStyle(false)}>
					read the code
				</a>
			</div>
		</div>
		<Panel
			style={{
				flex: 1,
				display: "flex",
				flexDirection: "column",
				gap: 20,
				padding: 28,
			}}
		>
			<div>
				<div
					style={{
						...monoStyle,
						fontSize: 14,
						color: C.muted,
						letterSpacing: "0.12em",
						textTransform: "uppercase",
					}}
				>
					what you need
				</div>
				<div
					style={{
						...monoStyle,
						fontSize: 16,
						color: C.ivory,
						marginTop: 8,
						lineHeight: 1.7,
					}}
				>
					a Fly account
					<br />
					the Sprites CLI
					<br />
					mise (the installer offers it)
				</div>
			</div>
			<div>
				<div
					style={{
						...monoStyle,
						fontSize: 14,
						color: C.muted,
						letterSpacing: "0.12em",
						textTransform: "uppercase",
					}}
				>
					what you get
				</div>
				<div
					style={{
						...monoStyle,
						fontSize: 16,
						color: C.ivory,
						marginTop: 8,
						lineHeight: 1.7,
					}}
				>
					the world URL
					<br />
					the join code
					<br />
					one seat URL per player
				</div>
			</div>
			<div>
				<div
					style={{
						...monoStyle,
						fontSize: 14,
						color: C.muted,
						letterSpacing: "0.12em",
						textTransform: "uppercase",
					}}
				>
					the card it prints
				</div>
				<div
					style={{
						marginTop: 8,
						border: `1px solid ${C.ring}`,
						borderRadius: 4,
						background: C.node,
						padding: "12px 14px",
						fontFamily: MONO,
						fontSize: 13,
						lineHeight: 1.8,
						color: C.muted,
					}}
				>
					<div style={{ color: C.ivory }}>harness-td</div>
					<div>world&nbsp; https://&lt;world&gt;</div>
					<div>code&nbsp;&nbsp; &lt;three words&gt;</div>
					<div>seat 1 https://&lt;seat-1&gt;</div>
					<div>seat 2 https://&lt;seat-2&gt;</div>
				</div>
			</div>
			<div
				style={{
					marginTop: "auto",
					borderTop: `1px solid ${C.ring}`,
					paddingTop: 16,
				}}
			>
				<div
					style={{
						...monoStyle,
						fontSize: 14,
						color: C.muted,
						letterSpacing: "0.12em",
						textTransform: "uppercase",
					}}
				>
					the brief
				</div>
				<div
					style={{
						...monoStyle,
						fontSize: 14,
						color: C.muted,
						marginTop: 8,
						lineHeight: 1.7,
					}}
				>
					agent on a Sprite · source on GitHub · the seat can use a Sprites
					connector for Ollama or OpenRouter.
				</div>
			</div>
		</Panel>
	</Shell>
);

const inlineCode: CSSProperties = {
	fontFamily: MONO,
	fontSize: "0.9em",
};

const Host: Page = () => (
	<Shell kicker="06 · host a party" page="06 / 08">
		<div
			style={{
				width: 700,
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<h1 style={{ ...headingBase, fontSize: 78 }}>
				host a
				<br />
				party.
			</h1>
			<p style={{ ...bodyBase, fontSize: 30, marginTop: 20, maxWidth: 640 }}>
				The host script asks how many players. It checks your Sprites org,
				shows the exact set, then builds it. When it finishes, it prints the
				world URL, the join code, and one seat per player. If something fails,
				it cleans up after itself.
			</p>
			<div style={{ marginTop: 24 }}>
				<Terminal
					lines={[
						"$ ./harness-td/host/host.sh",
						"$ ./harness-td/host/host.sh check",
					]}
				/>
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: 16,
				}}
			>
				want to look first? <span style={inlineCode}>check</span> shows the
				set without building.
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: "auto",
					lineHeight: 1.7,
				}}
			>
				macOS/Linux <span style={inlineCode}>host.sh</span> · Windows{" "}
				<span style={inlineCode}>host.cmd</span>
				<br />
				from a checkout: <span style={inlineCode}>./host/host.sh</span>
				<br />
				it shows the set before it replaces an old game.
			</div>
		</div>
		<HostDiagram />
	</Shell>
);

const Join: Page = () => (
	<Shell kicker="07 · join" page="07 / 08">
		<div
			style={{
				width: 700,
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<h1 style={{ ...headingBase, fontSize: 78 }}>
				take a
				<br />
				seat.
			</h1>
			<p style={{ ...bodyBase, fontSize: 30, marginTop: 20, maxWidth: 640 }}>
				Open the world URL on the shared screen and press START. Each player
				opens their seat at <span style={inlineCode}>/agent</span>, enters the
				join code as the password, and asks the agent to play. That's it.
			</p>
			<div style={{ marginTop: 22 }}>
				<Label>keep it private</Label>
				<p
					style={{
						...bodyBase,
						fontSize: 20,
						color: C.ivory,
						margin: "8px 0 0",
					}}
				>
					The join code is the only password. Don't put it on your public
					site.
				</p>
			</div>
			<div style={{ marginTop: 18 }}>
				<Label>your seat is also a site</Label>
				<p
					style={{
						...bodyBase,
						fontSize: 20,
						color: C.muted,
						margin: "8px 0 0",
					}}
				>
					<span style={inlineCode}>/site</span> serves{" "}
					<span style={inlineCode}>~/site</span>. Write{" "}
					<span style={inlineCode}>index.html</span> there and it's live. The
					site is public; keep the code off it.
				</p>
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: "auto",
					lineHeight: 1.7,
				}}
			>
				the agent introduces itself, says what it's doing, and can take over
				your Towers when you ask it to play for you. want a different tone or
				more autonomy? tell it to change <span style={inlineCode}>AGENTS.md</span>.
			</div>
		</div>
		<JoinDiagram />
	</Shell>
);

const Manage: Page = () => (
	<Shell kicker="08 · manage" page="08 / 08">
		<div
			style={{
				width: 700,
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<h1 style={{ ...headingBase, fontSize: 78 }}>
				keep the
				<br />
				set.
			</h1>
			<p style={{ ...bodyBase, fontSize: 30, marginTop: 20, maxWidth: 640 }}>
				<span style={inlineCode}>status</span> reprints the card.{" "}
				<span style={inlineCode}>destroy</span> removes only the named
				Harness TD sprites. Your other sprites stay put.
			</p>
			<div style={{ marginTop: 24 }}>
				<Terminal
					lines={[
						"$ ./harness-td/host/host.sh status",
						"$ ./harness-td/host/host.sh destroy",
					]}
				/>
			</div>
			<div
				style={{
					...monoStyle,
					fontSize: 14,
					color: C.muted,
					marginTop: "auto",
					lineHeight: 1.7,
				}}
			>
				the latest status has the current code. a reset means a new world and
				a new code.
			</div>
		</div>
		<ManageDiagram />
	</Shell>
);

export const meta: SlideMeta = {
	title: "harness-td — handbook",
	createdAt: "2026-11-30T05:08:51.913Z",
};

export default [
	Live,
	Trick,
	Like,
	How,
	Guide,
	Try,
	Host,
	Join,
	Manage,
] satisfies Page[];
