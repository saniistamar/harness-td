import { EXAMPLES } from '../examples';
import { runScenario, SITUATIONS } from './scenarios';

// Headless harness CLI: score programs across situations, no DOM.
//   pnpm run sim                                                  — everything
//   pnpm run sim -- --program=hunter --situation=rush --ticks=2000 --seed=7

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of argv) {
    const m = /^--([a-z]+)=(.*)$/.exec(a);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const ticks = args.ticks ? parseInt(args.ticks, 10) : 3000;
  const seed = args.seed ? parseInt(args.seed, 10) : 2026;
  const programs = Object.entries(EXAMPLES).filter(([name]) => !args.program || name === args.program);
  const situations = Object.keys(SITUATIONS).filter((name) => !args.situation || name === args.situation);

  const rows = [];
  for (const [pname, prog] of programs) {
    for (const sname of situations) {
      rows.push(runScenario(pname, prog, sname, ticks, seed));
    }
  }

  const pad = (s: string | number, n: number) => String(s).padStart(n);
  console.log(
    ['program', 'situation', 'spawn', 'kill', 'leak', 'leak%', 'shots', 'hits', 'acc%', '1st kill', 'error']
      .map((h, i) => (i < 10 ? pad(h, [8, 9, 6, 5, 5, 6, 6, 5, 5, 9][i]) : h))
      .join(' '),
  );
  for (const r of rows) {
    const leakPct = r.spawned ? ((100 * r.leaked) / r.spawned).toFixed(0) : '0';
    const acc = r.shots ? ((100 * r.hits) / r.shots).toFixed(0) : '—';
    console.log(
      [
        pad(r.program, 8),
        pad(r.situation, 9),
        pad(r.spawned, 6),
        pad(r.killed, 5),
        pad(r.leaked, 5),
        pad(`${leakPct}%`, 6),
        pad(r.shots, 6),
        pad(r.hits, 5),
        pad(`${acc}%`, 5),
        pad(r.firstKillTick ?? '—', 9),
        `  ${r.error ?? ''}`,
      ].join(' '),
    );
  }
  console.log(`\n${ticks} ticks per run, seed ${seed}, situations: ${situations.join(', ')}`);
}

main();
