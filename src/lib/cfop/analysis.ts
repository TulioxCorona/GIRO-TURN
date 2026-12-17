// Divide una resolución en fases CFOP: cruz, F2L (con cada par), OLL y PLL.
// Para cada fase: tiempo, giros, giros por segundo y, en OLL y PLL, el caso y el tiempo
// que tardaste en reconocerlo (la pausa antes del primer giro de esa fase).
import { SOLVED, applyMove, applyMoves, parseMove, invertMove, isSolved, type Face } from '../cube-state';
import { monotonic } from '../timing';
import { layout, cubieOk, FACE_ORDER } from './engine';
import { withTop, ollKey, pllKey, ollPattern, OLL_TABLE, PLL_TABLE, OLL_SOLVED_KEY, PLL_SOLVED_KEY } from './cases';
import type { Solve } from '../stats';

export type PhaseId = 'cross' | 'f2l' | 'oll' | 'pll';

export interface Phase {
  id: PhaseId;
  name: string;
  time: number;           // ms
  moves: number;
  tps: number;
  recognition: number;    // ms de pausa antes del primer giro de la fase
  skipped: boolean;
  caseId?: string;        // "27", "T"…
  pattern?: boolean[];    // dibujo del caso de OLL
}

export interface Analysis {
  crossColor: string;     // letra de cara del esquema estándar (U, D…) = color de la cruz
  phases: Phase[];
  pairs: number[];        // ms de cada par de F2L (4)
  total: number;
}

const NAMES: Record<PhaseId, string> = { cross: 'Cruz', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };

const cache = new Map<string, Analysis | null>();

export function analyze(solve: Solve): Analysis | null {
  if (cache.has(solve.id)) return cache.get(solve.id)!;
  const res = compute(solve);
  cache.set(solve.id, res);
  return res;
}

function compute(solve: Solve): Analysis | null {
  const moves = solve.moves ?? [];
  if (moves.length < 8 || solve.penalty === 'dnf') return null;
  const names = moves.map(([m]) => m);
  const times = monotonic(moves.map(([, t]) => t));
  const trusted = !!solve.start && isSolved(applyMoves(solve.start, names.join(' ')));
  const start = trusted ? solve.start! : applyMoves(SOLVED, names.map(invertMove).reverse().join(' '));
  const states = [start];
  for (const m of names) states.push(applyMove(states[states.length - 1], parseMove(m)!));
  const n = names.length;
  const tAt = (i: number) => (i === 0 ? 0 : times[i - 1]);
  const total = Math.max(times[n - 1], solve.time);

  // Color de la cruz: el que termina antes su F2L (o, si no, su cruz).
  let best: { face: Face; cross: number; f2l: number } | null = null;
  for (const face of FACE_ORDER) {
    const L = layout(face);
    const crossOk = (s: string) => L.cross.every((c) => cubieOk(s, c));
    const f2lOk = (s: string) => crossOk(s) && L.pairs.every((p) => cubieOk(s, p.corner) && cubieOk(s, p.edge));
    let cross = -1, f2l = -1;
    for (let i = 0; i <= n; i++) {
      if (cross < 0 && crossOk(states[i])) cross = i;
      if (cross >= 0 && f2lOk(states[i])) { f2l = i; break; }
    }
    if (cross < 0) continue;
    const score = f2l >= 0 ? f2l : n + 1 + cross;
    const bestScore = best ? (best.f2l >= 0 ? best.f2l : n + 1 + best.cross) : Infinity;
    if (score < bestScore) best = { face, cross, f2l };
  }
  if (!best || best.f2l < 0) return null; // no parece CFOP

  const L = layout(best.face);
  const crossOk = (s: string) => L.cross.every((c) => cubieOk(s, c));
  const topColor = start[FACE_ORDER.indexOf(L.opposite) * 9 + 4];

  // Pares: cuándo se llega a 1, 2, 3 y 4 pares resueltos (con la cruz bien).
  const pairs: number[] = [];
  let level = 0;
  for (let i = best.cross; i <= best.f2l; i++) {
    const s = states[i];
    if (!crossOk(s)) continue;
    const solved = L.pairs.filter((p) => cubieOk(s, p.corner) && cubieOk(s, p.edge)).length;
    while (level < solved && level < 4) { level++; pairs.push(i); }
  }
  while (pairs.length < 4) pairs.push(best.f2l);

  // OLL termina cuando la cara de arriba queda de un solo color (con el F2L bien).
  const topFace = FACE_ORDER.indexOf(L.opposite);
  const oriented = (s: string) => s.slice(topFace * 9, topFace * 9 + 9).split('').every((c) => c === s[topFace * 9 + 4]);
  let oll = n;
  for (let i = best.f2l; i <= n; i++) if (oriented(states[i])) { oll = i; break; }

  const phase = (id: PhaseId, a: number, b: number, extra: Partial<Phase> = {}): Phase => {
    const time = Math.max(0, (b >= n ? total : tAt(b)) - tAt(a));
    const mv = b - a;
    const recognition = mv > 0 && a > 0 ? Math.max(0, times[a] - tAt(a)) : 0;
    return { id, name: NAMES[id], time, moves: mv, tps: time > 0 ? mv / (time / 1000) : 0, recognition, skipped: mv === 0, ...extra };
  };

  // Casos, vistos con la última capa arriba
  const ollState = withTop(states[best.f2l], topColor);
  const ollK = ollKey(ollState);
  const ollCase = ollK === OLL_SOLVED_KEY ? undefined : OLL_TABLE.get(ollK);
  const pllState = withTop(states[oll], topColor);
  const pllK = pllKey(pllState);
  const pllCase = pllK === PLL_SOLVED_KEY ? undefined : PLL_TABLE.get(pllK);

  const phases: Phase[] = [
    phase('cross', 0, best.cross, { recognition: 0 }),
    phase('f2l', best.cross, best.f2l),
    phase('oll', best.f2l, oll, { caseId: ollCase, pattern: ollCase ? ollPattern(ollState) : undefined }),
    phase('pll', oll, n, { caseId: pllCase }),
  ];
  // Tiempo de cada par: desde el par anterior (o desde la cruz)
  const pairTimes = pairs.map((p, i) => Math.max(0, tAt(p) - tAt(i === 0 ? best!.cross : pairs[i - 1])));

  return { crossColor: best.face, phases, pairs: pairTimes, total };
}

/** Proporción típica de cada fase en CFOP, para comparar. */
export const TYPICAL_SHARE: Record<PhaseId, number> = { cross: 0.13, f2l: 0.5, oll: 0.17, pll: 0.2 };
