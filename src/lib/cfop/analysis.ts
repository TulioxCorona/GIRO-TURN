// Divide una resolución en fases CFOP: cruz, F2L (con cada par), OLL y PLL.
//
// Cómo se decide cada corte:
// - Cruz: sus 4 aristas en su lugar. Si metiste un par con la cruz corrida (falta un giro de la
//   cara de abajo), la cruz cuenta desde que sus aristas quedaron bien entre sí.
// - F2L: cruz y 4 pares, por primera vez.
// - OLL: F2L intacto y la cara de arriba de un solo color. (A medio algoritmo la cara puede
//   verse completa por casualidad, por eso se exige el F2L.)
// - PLL: hasta el final; el último giro para acomodar la capa se mide aparte.
import { applyMove, parseMove, type Face } from '../cube-state';
import { resolveSolve, countTurns, type Resolved } from '../resolve';
import { crossDepth } from '../cross/solver';
import { layout, cubieOk, FACE_ORDER } from './engine';
import { withTop, ollKey, pllKey, ollPattern, OLL_TABLE, PLL_TABLE, OLL_SOLVED_KEY, PLL_SOLVED_KEY } from './cases';
import type { Solve } from '../stats';

export type PhaseId = 'cross' | 'f2l' | 'oll' | 'pll';

export interface Phase {
  id: PhaseId;
  name: string;
  time: number;           // ms
  moves: number;          // giros (R2 cuenta 1)
  from: number;           // índices en Analysis.names
  to: number;
  tps: number;
  recognition: number;    // ms hasta el primer giro que no sea de la capa de arriba
  skipped: boolean;       // no hizo falta algoritmo
  looks: number;          // OLL y PLL: en cuántos pasos se hizo (0 si se saltó)
  mistake: boolean;       // se desarmó el F2L a medio camino y hubo que rehacer
  caseId?: string;        // "27", "T"…
  pattern?: boolean[];    // dibujo del caso de OLL
  auf?: { time: number; moves: number }; // PLL: giro final de la capa
}

export interface Pair {
  time: number;
  moves: number;
  pause: number;          // ms antes de su primer giro
  colors: [string, string] | null; // colores laterales del par
}

export interface Analysis {
  crossColor: string;     // letra de cara del esquema estándar (U, D…) = color de la cruz
  phases: Phase[];
  pairs: Pair[];          // los 4 pares de F2L
  xcross: number;         // pares que ya estaban al terminar la cruz
  crossOptimal: number | null;
  f2lIdle: number;        // ms parado dentro del F2L (pausas claramente más largas que tu ritmo)
  byLayers: boolean;      // esquinas primero y luego aristas (método por capas)
  total: number;
  names: string[];
  added: number[];        // giros recuperados
  quality: 'exact' | 'repaired' | 'approx' | 'manual';
}

export type Reason = 'none' | 'few' | 'dnf' | 'method' | 'lost';
type Outcome = { a: Analysis | null; why: Reason };

const NAMES: Record<PhaseId, string> = { cross: 'Cruz', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };

const cache = new Map<string, Outcome>();
function outcome(solve: Solve): Outcome {
  // La penalización cambia si se puede analizar, así que es parte de la llave
  const k = `${solve.id}|${solve.penalty === 'dnf'}`;
  let o = cache.get(k);
  if (!o) { o = compute(solve); cache.set(k, o); }
  return o;
}
export const analyze = (solve: Solve): Analysis | null => outcome(solve).a;

const WHY: Record<Reason, string> = {
  none: '',
  few: 'Son muy pocos giros para dividirla en fases.',
  dnf: 'El cubo no quedó resuelto, así que no se puede dividir en fases.',
  method: 'No parece CFOP. Las fases solo se calculan con cruz, F2L, OLL y PLL.',
  lost: 'Se perdieron demasiados giros por Bluetooth y no se pudieron recuperar.',
};
export const whyNot = (solve: Solve): string => WHY[outcome(solve).why];

const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };

function compute(solve: Solve): Outcome {
  if (!solve.moves?.length) return fromSplits(solve);
  if (solve.moves.length < 8) return { a: null, why: 'few' };
  const r = resolveSolve(solve);
  if (solve.penalty === 'dnf' && r.status !== 'exact') return { a: null, why: 'dnf' };
  return phasesOf(r, solve);
}

/** Sin cubo inteligente: las fases que marcaste con toques. */
function fromSplits(solve: Solve): Outcome {
  if (solve.splits?.length !== 3 || solve.penalty === 'dnf') return { a: null, why: 'none' };
  const e = [...solve.splits, solve.time];
  const phases = (['cross', 'f2l', 'oll', 'pll'] as PhaseId[]).map((id, i): Phase => ({
    id, name: NAMES[id], time: Math.max(0, e[i] - (e[i - 1] ?? 0)), moves: 0, from: 0, to: 0, tps: 0,
    recognition: 0, skipped: false, looks: 0, mistake: false,
  }));
  return { why: 'none', a: { crossColor: '', phases, pairs: [], xcross: 0, crossOptimal: null, f2lIdle: 0, byLayers: false, total: solve.time, names: [], added: [], quality: 'manual' } };
}

const D_TURNS = ['', '2', "'"];

function phasesOf(r: Resolved, solve: Solve): Outcome {
  const { names, times } = r;
  const n = names.length;
  const total = Math.max(times[n - 1], solve.time);
  // Instante en que se llega al estado i; el último llega hasta el tiempo oficial
  const tAt = (i: number) => (i <= 0 ? 0 : i >= n ? total : times[i - 1]);
  // Si faltan giros que no se pudieron recuperar, hay dos lecturas: desde el inicio (buena antes del
  // hueco) y desde el final (buena después). Cada comprobación acepta la que cuadre.
  const reads = r.forward ? [r.forward, r.states] : [r.states];
  const pick = (i: number, ok: (s: string) => boolean): string | null => {
    for (const st of reads) if (ok(st[i])) return st[i];
    return null;
  };

  // ---------- Color de la cruz: el que completa antes su cruz y su F2L ----------
  interface Cand { face: Face; L: ReturnType<typeof layout>; cross: number; f2l: number }
  let best: Cand | null = null;
  for (const face of FACE_ORDER) {
    const L = layout(face);
    const crossOk = (s: string) => L.cross.every((c) => cubieOk(s, c));
    const f2lOk = (s: string) => crossOk(s) && L.pairs.every((p) => cubieOk(s, p.corner) && cubieOk(s, p.edge));
    let cross = -1, f2l = -1;
    for (let i = 0; i <= n; i++) {
      if (cross < 0 && pick(i, crossOk)) cross = i;
      if (cross >= 0 && pick(i, f2lOk)) { f2l = i; break; }
    }
    if (f2l < 0) continue;
    // Cuentan las dos cosas: justo antes del último giro, el F2L de otro color también está completo
    if (!best || f2l + cross < best.f2l + best.cross) best = { face, L, cross, f2l };
  }
  if (!best) return { a: null, why: 'lost' };
  const { face, L, f2l } = best;
  const top = L.opposite;
  const crossOk = (s: string) => L.cross.every((c) => cubieOk(s, c));
  const pairOk = (s: string, p: (typeof L.pairs)[number]) => cubieOk(s, p.corner) && cubieOk(s, p.edge);
  const f2lOk = (s: string) => crossOk(s) && L.pairs.every((p) => pairOk(s, p));
  const solvedPairs = (s: string) => L.pairs.map((p, i) => (pairOk(s, p) ? i : -1)).filter((i) => i >= 0);

  // ---------- Fin de la cruz ----------
  let cross = best.cross;
  /** El estado con la cara de la cruz girada hasta que la cruz cuadra con los centros (o null). */
  const aligned = (s: string): string | null => {
    if (crossOk(s)) return s;
    for (const t of D_TURNS) { const x = applyMove(s, parseMove(face + t)!); if (crossOk(x)) return x; }
    return null;
  };
  // ¿Se metieron pares con la cruz corrida? Entonces la cruz terminó antes de alinearse.
  let shifted = false;
  for (let i = 0; i < cross; i++) {
    const s = pick(i, (x) => aligned(x) !== null);
    if (!s) continue;
    const before = solvedPairs(aligned(s)!).length;
    const now = solvedPairs(pick(cross, crossOk)!).length;
    if (now > before && names.slice(i, cross).some((m) => m[0] !== face)) { cross = i; shifted = true; }
    break;
  }
  const crossTurns = countTurns(names.slice(0, cross));
  const crossState = pick(cross, (s) => aligned(s) !== null)!;
  const freePairs = solvedPairs(aligned(crossState)!);
  // Roux, Petrus, esquinas primero…: la cruz aparece hasta el final, con casi todo ya resuelto
  if ((freePairs.length >= 3 && crossTurns > 14) || (freePairs.length === 2 && crossTurns > 24)) return { a: null, why: r.status === 'guess' ? 'lost' : 'method' };

  // ---------- Pares ----------
  const ends: { at: number; pair: number }[] = freePairs.map((pair) => ({ at: cross, pair }));
  for (let i = cross; i <= f2l && ends.length < 4; i++) {
    const s = pick(i, (x) => (shifted ? aligned(x) !== null : crossOk(x)));
    if (!s) continue;
    const now = solvedPairs(shifted ? aligned(s)! : s);
    if (now.length <= ends.length) continue;
    // Los nuevos son los que no se habían contado
    const seen = new Set(ends.map((e) => e.pair));
    for (const p of now) if (!seen.has(p) && ends.length < now.length) ends.push({ at: i, pair: p });
  }
  const missing = [0, 1, 2, 3].filter((p) => !ends.some((e) => e.pair === p));
  while (ends.length < 4) ends.push({ at: f2l, pair: missing.shift()! });
  // Tres pares de golpe (o dos, si ahí se acabó todo) no pasa en CFOP: es otro método terminando
  const together = Math.max(...ends.map((e) => (e.at > cross ? ends.filter((x) => x.at === e.at).length : 0)));
  if (together >= 3 || (together === 2 && countTurns(names.slice(f2l)) < 4 && ends[3].at === ends[2].at)) return { a: null, why: r.status === 'guess' ? 'lost' : 'method' };
  const pairs: Pair[] = ends.map((e, i) => {
    const a = i === 0 ? cross : ends[i - 1].at;
    const faces = L.pairs[e.pair].edge.stickers.map((x) => FACE_ORDER[Math.floor(x / 9)]);
    return {
      time: Math.max(0, tAt(e.at) - tAt(a)),
      moves: countTurns(names.slice(a, e.at)),
      pause: e.at > a ? Math.max(0, times[a] - tAt(a)) : 0,
      colors: [faces[0], faces[1]],
    };
  });

  // Por capas: las 4 esquinas de abajo listas cuando casi ninguna arista de en medio lo está
  let byLayers = false;
  for (let i = cross; i < f2l; i++) {
    const s = pick(i, crossOk);
    if (!s || !L.pairs.every((p) => cubieOk(s, p.corner))) continue;
    byLayers = solvedPairs(s).length <= 1 && freePairs.length <= 1;
    break;
  }

  // Tiempo parado en el F2L: lo que pasa de tu ritmo en las pausas claramente largas
  const gaps = (a: number, b: number) => names.slice(a, b).map((_, k) => Math.max(0, times[a + k] - tAt(a + k)));
  const pace = median(gaps(cross, f2l));
  const long = Math.max(450, pace * 2.5);
  const f2lIdle = gaps(cross, f2l).reduce((a, g) => a + (g > long ? g - pace : 0), 0);

  // ---------- OLL ----------
  const topI = FACE_ORDER.indexOf(top) * 9;
  const topOk = (s: string) => { for (let i = 0; i < 9; i++) if (s[topI + i] !== s[topI + 4]) return false; return true; };
  let oll = n;
  for (let i = f2l; i <= n; i++) if (pick(i, (s) => f2lOk(s) && topOk(s))) { oll = i; break; }

  const ollState = withTop(pick(f2l, f2lOk)!, top);
  const ollK = ollKey(ollState);
  const ollCase = ollK === OLL_SOLVED_KEY ? undefined : OLL_TABLE.get(ollK);
  const pllState = withTop(pick(oll, (s) => f2lOk(s) && topOk(s))!, top);
  const pllK = pllKey(pllState);
  const pllSkip = pllK === PLL_SOLVED_KEY;
  const pllCase = pllSkip ? undefined : PLL_TABLE.get(pllK);

  /**
   * Recorre OLL o PLL buscando descansos: momentos con el F2L intacto y la última capa distinta.
   * Un descanso seguido de una pausa es un paso más (OLL en 2 pasos). Sin pausa es parte del mismo
   * algoritmo: hay varios que pasan por ahí a la mitad.
   */
  function steps(a: number, b: number, keyOf: (s: string) => string) {
    if (b <= a) return { looks: 0, mistake: false };
    const g = gaps(a, b);
    const beat = median(g.slice(1));
    const pauseMin = Math.max(300, beat * 2.5);
    let last = keyOf(withTop(pick(a, f2lOk)!, top));
    let looks = 1, lastRest = a, mistake = false;
    for (let i = a + 1; i <= b; i++) {
      const s = pick(i, f2lOk);
      if (!s) continue;
      if (countTurns(names.slice(lastRest, i)) > 24) mistake = true;
      lastRest = i;
      if (i === b) break;
      const k = keyOf(withTop(s, top));
      if (k === last) continue;
      let j = i;
      while (j < b && names[j][0] === top) j++;
      if (j < b && times[j] - tAt(i) >= pauseMin) { looks++; last = k; }
    }
    return { looks, mistake };
  }
  const llKey = (s: string) => ollKey(s) + '|' + pllKey(s);
  const ollSteps = steps(f2l, oll, ollKey);

  // PLL: hasta que la capa quedó bien salvo girarla
  const isDone = (s: string) => { for (let i = 0; i < 54; i++) if (s[i] !== s[Math.floor(i / 9) * 9 + 4]) return false; return true; };
  const nearDone = (s: string) => ['', '2', "'"].some((t) => isDone(applyMove(s, parseMove(top + t)!))) || isDone(s);
  let pllEnd = n;
  for (let i = oll; i <= n; i++) if (pick(i, nearDone)) { pllEnd = i; break; }
  const pllSteps = pllSkip ? { looks: 0, mistake: false } : steps(oll, pllEnd, llKey);

  const phase = (id: PhaseId, a: number, b: number, extra: Partial<Phase> = {}): Phase => {
    const time = Math.max(0, tAt(b) - tAt(a));
    const moves = countTurns(names.slice(a, b));
    return { id, name: NAMES[id], time, moves, from: a, to: b, tps: time > 0 ? moves / (time / 1000) : 0, recognition: 0, skipped: a === b, looks: 0, mistake: false, ...extra };
  };
  // Reconocer: hasta el primer giro que ya es del algoritmo. Acomodar la capa de arriba es parte de reconocer.
  const recog = (a: number, b: number) => {
    let j = a;
    while (j < b && names[j][0] === top) j++;
    return j < b ? Math.max(0, times[j] - tAt(a)) : 0;
  };

  const phases: Phase[] = [
    phase('cross', 0, cross),
    phase('f2l', cross, f2l, { recognition: f2l > cross ? Math.max(0, times[cross] - tAt(cross)) : 0 }),
    phase('oll', f2l, oll, { recognition: recog(f2l, oll), ...ollSteps, caseId: ollCase, pattern: ollK === OLL_SOLVED_KEY ? undefined : ollPattern(ollState) }),
    phase('pll', oll, n, {
      recognition: pllSkip ? 0 : recog(oll, n), ...pllSteps, caseId: pllCase, skipped: pllSkip,
      auf: pllEnd < n ? { time: tAt(n) - tAt(pllEnd), moves: countTurns(names.slice(pllEnd, n)) } : undefined,
    }),
  ];
  const known = r.status !== 'guess' ? r.states[0] : r.forward?.[0];
  return {
    why: 'none',
    a: {
      crossColor: face, phases, pairs, xcross: freePairs.length, crossOptimal: known ? crossDepth(known, face) : null,
      f2lIdle, byLayers, total, names, added: r.added,
      quality: r.status === 'exact' ? 'exact' : r.status === 'repaired' ? 'repaired' : 'approx',
    },
  };
}

/** Proporción típica de cada fase en CFOP, para comparar (referencia aproximada). */
export const TYPICAL_SHARE: Record<PhaseId, number> = { cross: 0.13, f2l: 0.5, oll: 0.17, pll: 0.2 };
