---
version: 2
slug: "pie-agent"
primary_target: "slides/slides/pie-agent/index.tsx"
related_targets: []
---

# Surface brief — pie agent concept deck

## Scope and mode

- Target: the nine-spread concept deck `slides/slides/pie-agent/index.tsx`.
- Mode: **Read** — the team reads the concept and decides whether the
  seat is right; the deck is a design artifact, not a product route.
- Audience: the founder and the implementing agents; no player sees
  this surface.
- Job: understand what pie agent is, where the human sits, and what is
  true, proposed, or open. Action: none inside the deck; it closes the
  concept round.
- Constraints: the pie deck's tokens and faces, no new palette, no new
  dependency, 1920 × 1080 spreads, claim marks on every proposal.

## Direction contract

THESIS: The seat is a counter under the board: the game arrives as a
stamped ticket, the human keeps the harness, the agent works the line.
The deck refuses the console/cockpit default — no gauges, no control
panels; a seat is a reading position.

OWN-WORLD: The pie's warm charcoal plates, ivory glyphs, crust amber,
Saira Condensed, Saira and Spline Sans Mono. The terminal is a printed
ticket, not a black screen: node ground, hairline rings, an amber stamp.
State by shape; one signal.

STORY: the reader understands the terminal as the agent's whole world,
the text board as the game, the stamp as honesty, the harness as the
human's only authorship, and any shell as the same door.

FIRST VIEWPORT: the cover — the title, then the terminal session with
the refusal and the accepted load, the marks legend and the seat's line
in the margins.

FORM: nine run-book spreads; the ticket is the unit; every claim marked
true, proposed, or open. **No roll:** this deck extends the committed
pie world — its tokens, faces, and the Frame / Margin / Spread
components are inherited; no concept tournament and no seed key.

FINISH: every spread captured at 1920 × 1080 in
`.impeccable/review/` (`01-cover.png` … `09-watch.png`); the detector
runs clean; this brief is the record. The deck is fixed-canvas, so the
capture set is its native 1920 × 1080 viewport; no responsive variant
exists and none is claimed.

## Unresolved decisions

- ~~The daemon's IPC and idle exit.~~ Resolved by harness-td/024 D9:
  loopback HTTP on an ephemeral port, bearer token, a state file under
  `XDG_STATE_HOME`, spawn-on-demand under a per-origin lock, a 15-minute
  idle exit, and `watch` holding it open.
- ~~The distro's provider credentials under its own agent directory.~~
  Resolved by harness-td/024 D4: the seat links `auth.json` and
  `models.json` from `~/.pi/agent/`; it never copies them.
- The seated-human convention for a second human (still open).
