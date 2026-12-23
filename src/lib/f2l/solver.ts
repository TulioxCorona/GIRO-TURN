// Soluciones cortas de F2L, par por par, con giros como los haría una persona.
//
// Se usan "disparadores": secuencias de hasta 4 giros que sacan y meten piezas sin tocar la cruz ni los
// pares ya hechos (R U R', F' U' F, R' F R F'…). Se generan todas y se comprueba cada una en el cubo;
// después se busca la combinación más corta para el par. No es el óptimo matemático (ese usa giros
// de abajo y de atrás incómodos), sino lo más corto que se puede ejecutar bien.
import { FACES, applyMove, parseMove, type Face } from '../cube-state';
import { layout, cubieOk, FACE_ORDER } from '../cfop/engine';
import { countTurns } from '../resolve';

const N = 54;
const IDENT = Array.from({ length: N }, (_, i) => String.fromCharCode(48 + i)).join('');
/** A dónde va la calcomanía de cada lugar con un giro. */
const toOf = (m: string) => {
  const a = applyMove(IDENT, parseMove(m)!);
  const to = new Uint8Array(N);
  for (let i = 0; i < N; i++) to[a.charCodeAt(i) - 48] = i;
  return to;
};
const TURNS = FACES.flatMap((f) => [f, f + '2', f + "'"]);
const TO = new Map(TURNS.map((m) => [m, toOf(m)]));
const OPP: Record<string, string> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };

interface Word { moves: string[]; to: Uint8Array; slots: number }  // slots: bits de los pares que desarma
interface Geo {
  L: ReturnType<typeof layout>;
  words: Word[];
  cornerAt: Map<number, number>; edgeAt: Map<number, number>;     // calcomanía → 0..23
  cornerF: number[]; edgeF: number[];
  dist: Map<string, Uint8Array>;
}
const geos = new Map<Face, Geo>();

function geo(face: Face): Geo {
  let g = geos.get(face);
  if (g) return g;
  const L = layout(face);
  const cross = L.cross.flatMap((c) => c.stickers);
  const slot = L.pairs.map((p) => [...p.corner.stickers, ...p.edge.stickers]);
  const kind = (n: number) => Array.from({ length: N }, (_, i) => i).filter((i) => i % 9 !== 4 && (i % 9 % 2 === 0 ? 3 : 2) === n);
  const cornerF = kind(3), edgeF = kind(2);
  const found = new Map<string, Word>();
  const faces = FACES.filter((f) => f !== face);
  const walk = (moves: string[], to: Uint8Array) => {
    if (moves.length && cross.every((p) => to[p] === p)) {
      // Lo que empieza o termina girando la capa libre se arma juntando piezas más simples
      const edgeU = moves.length > 1 && (moves[0][0] === L.opposite || moves[moves.length - 1][0] === L.opposite);
      if (!edgeU) {
        const k = String.fromCharCode(...to);
        const old = found.get(k);
        if (!old || moves.length < old.moves.length) {
          let slots = 0;
          slot.forEach((s, i) => { if (s.some((p) => to[p] !== p)) slots |= 1 << i; });
          found.set(k, { moves: [...moves], to, slots });
        }
      }
    }
    if (moves.length === 4) return;
    const prev = moves.length ? moves[moves.length - 1][0] : '';
    for (const f of faces) {
      if (f === prev || (OPP[f] === prev && f < prev)) continue;
      for (const s of ['', "'", '2']) {
        const t = TO.get(f + s)!;
        const n = new Uint8Array(N);
        for (let i = 0; i < N; i++) n[i] = t[to[i]];
        walk([...moves, f + s], n);
      }
    }
  };
  walk([], Uint8Array.from({ length: N }, (_, i) => i));
  const words = [...found.values()].filter((w) => w.to.some((x, i) => x !== i));
  g = { L, words, cornerF, edgeF, cornerAt: new Map(cornerF.map((f, i) => [f, i])), edgeAt: new Map(edgeF.map((f, i) => [f, i])), dist: new Map() };
  geos.set(face, g);
  return g;
}

/** Dónde están la esquina y la arista del par p: 24 × 24 lugares. */
function where(g: Geo, state: string, p: number): number {
  const { corner, edge } = g.L.pairs[p];
  const col = (i: number) => FACE_ORDER[Math.floor(i / 9)] as string;
  const cc = corner.stickers.map(col), ec = edge.stickers.map(col);
  let c = -1, e = -1;
  const find = (cols: string[], cubies: number[][]) => {
    for (const st of cubies) if (cols.every((x) => st.some((i) => state[i] === x))) return st.find((i) => state[i] === cols[0])!;
    return -1;
  };
  c = find(cc, CORNERS); e = find(ec, EDGES);
  return g.cornerAt.get(c)! * 24 + g.edgeAt.get(e)!;
}
const CORNERS: number[][] = [], EDGES: number[][] = [];
{
  // Todas las piezas del cubo: las de la cruz, pares y capa opuesta de dos caras contrarias las cubren
  const seen = new Set<string>();
  for (const f of FACES) for (const c of [...layout(f).cross, ...layout(f).pairs.flatMap((p) => [p.corner, p.edge])]) {
    const k = [...c.stickers].sort((a, b) => a - b).join();
    if (seen.has(k)) continue;
    seen.add(k); (c.stickers.length === 3 ? CORNERS : EDGES).push(c.stickers);
  }
}

const usable = (g: Geo, solved: number) => g.words.filter((w) => (w.slots & solved) === 0);
const step = (g: Geo, s: number, w: Word) => g.cornerAt.get(w.to[g.cornerF[Math.floor(s / 24)]])! * 24 + g.edgeAt.get(w.to[g.edgeF[s % 24]])!;

/** Giros que faltan para meter el par p desde cada posición, sin tocar los pares de `solved`. */
function distances(g: Geo, p: number, solved: number): Uint8Array {
  const k = `${p}|${solved}`;
  let d = g.dist.get(k);
  if (d) return d;
  d = new Uint8Array(576).fill(255);
  const { corner, edge } = g.L.pairs[p];
  const goal = g.cornerAt.get(corner.stickers[0])! * 24 + g.edgeAt.get(edge.stickers[0])!;
  d[goal] = 0;
  const words = usable(g, solved);
  const buckets: number[][] = [[goal]];
  for (let c = 0; c < buckets.length; c++) for (const s of buckets[c] ?? []) {
    if (d[s] !== c) continue;
    // Los disparadores vienen con su inverso y cuestan lo mismo: el camino sirve en los dos sentidos
    for (const w of words) {
      const n = step(g, s, w), nc = c + w.moves.length;
      if (nc < d[n]) { d[n] = nc; (buckets[nc] ??= []).push(n); }
    }
  }
  g.dist.set(k, d);
  return d;
}

/** Junta giros seguidos de la misma cara. */
export function tidy(moves: string[]): string[] {
  const out: string[] = [];
  const q = (m: string) => (m.endsWith('2') ? 2 : m.endsWith("'") ? 3 : 1);
  for (const m of moves) {
    const last = out[out.length - 1];
    if (last && last[0] === m[0]) {
      out.pop();
      const n = (q(last) + q(m)) % 4;
      if (n) out.push(m[0] + (n === 2 ? '2' : n === 3 ? "'" : ''));
    } else out.push(m);
  }
  return out;
}

const run = (s: string, ms: string[]) => { for (const m of ms) s = applyMove(s, parseMove(m)!); return s; };
export const pairSolved = (state: string, face: Face, p: number) => { const x = geo(face).L.pairs[p]; return cubieOk(state, x.corner) && cubieOk(state, x.edge); };
export const crossOk = (state: string, face: Face) => layout(face).cross.every((c) => cubieOk(state, c));
export function solvedPairs(state: string, face: Face): number[] { return [0, 1, 2, 3].filter((p) => pairSolved(state, face, p)); }
/** Colores laterales de cada par. */
export function pairColors(face: Face, p: number): [Face, Face] { const s = layout(face).pairs[p].edge.stickers; return [FACE_ORDER[Math.floor(s[0] / 9)], FACE_ORDER[Math.floor(s[1] / 9)]]; }

/** Hasta `max` soluciones cortas para el par p (la cruz debe estar hecha). De la más corta y cómoda a la menos. */
export function pairSolutions(state: string, face: Face, p: number, max = 3, extra = 2): string[][] {
  const g = geo(face);
  const solved = solvedPairs(state, face).filter((x) => x !== p).reduce((a, x) => a | (1 << x), 0);
  const d = distances(g, p, solved);
  const from = where(g, state, p);
  if (d[from] === 0) return [[]];
  if (d[from] === 255) return [];
  const words = usable(g, solved);
  const res = new Map<string, string[]>();
  const U = g.L.opposite;
  const go = (s: number, left: number, acc: string[], lastU: boolean) => {
    if (res.size >= 1500) return;
    if (d[s] === 0) { const t = tidy(acc); res.set(t.join(' '), t); return; }
    for (const w of words) {
      const isU = w.moves.length === 1 && w.moves[0][0] === U;
      if (isU && lastU) continue;
      const n = step(g, s, w);
      if (d[n] === 255 || d[n] + w.moves.length > left) continue;
      go(n, left - w.moves.length, [...acc, ...w.moves], isU);
    }
  };
  // Un camino algo más largo puede quedar más corto al juntar giros de la misma cara (R' R2 → R)
  go(from, d[from] + extra, [], false);
  // Mismo largo: primero con menos caras distintas y menos giros dobles
  const score = (m: string[]) => m.length + 0.25 * new Set(m.filter((x) => x[0] !== U).map((x) => x[0])).size + 0.15 * m.filter((x) => x.endsWith('2') && x[0] !== U).length;
  return [...res.values()].sort((a, b) => score(a) - score(b)).slice(0, max);
}

export interface Plan { pairs: { pair: number; moves: string[] }[]; turns: number }
/** Todo lo que falta del F2L, probando los órdenes posibles de los pares. */
export function f2lPlan(state: string, face: Face): Plan {
  let best: Plan = { pairs: [], turns: Infinity };
  const go = (s: string, acc: Plan['pairs'], turns: number) => {
    const left = [0, 1, 2, 3].filter((p) => !pairSolved(s, face, p));
    if (!left.length) { if (turns < best.turns) best = { pairs: acc, turns }; return; }
    if (turns + left.length * 3 >= best.turns) return;
    const opts = left.flatMap((p) => pairSolutions(s, face, p, 2, 1).map((moves) => ({ p, moves }))).sort((a, b) => a.moves.length - b.moves.length);
    for (const o of opts) go(run(s, o.moves), [...acc, { pair: o.p, moves: o.moves }], turns + o.moves.length);
  };
  go(state, [], 0);
  return best;
}
export { run as runMoves, countTurns };
export const wordCount = (face: Face) => geo(face).words.length;

export interface F2lScramble { moves: string[]; plan: Plan }
/**
 * Mezcla corta que revuelve `n` pares sin deshacer la cruz: sirve sobre cualquier cubo con el F2L hecho,
 * sin importar cómo esté la última capa. Se arma con disparadores al azar y se descarta si salió fácil.
 */
export function f2lScramble(face: Face, n: number, solved: string, rnd: () => number = Math.random): F2lScramble {
  const g = geo(face), U = g.L.opposite;
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const least = [0, 5, 9, 14, 18][n], cap = [0, 9, 13, 16, 19][n];
  let best: F2lScramble | null = null;
  for (let t = 0; t < 4000; t++) {
    if (t >= 600 && best) break;
    const steps = n === 4 ? 4 + (t & 1) : n + 1;
    const order = [0, 1, 2, 3].sort(() => rnd() - 0.5);
    const keep = order.slice(n).reduce((a, x) => a | (1 << x), 0);
    const words = g.words.filter((w) => w.slots && !(w.slots & keep));
    let moves: string[] = [];
    for (let i = 0; i < steps; i++) {
      if (i) moves.push(U + pick(['', "'", '2']));
      moves.push(...pick(words).moves);
    }
    moves = tidy(moves);
    if (moves.length > cap) continue;
    const st = run(solved, moves);
    if (solvedPairs(st, face).length !== 4 - n) continue;
    const plan = f2lPlan(st, face);
    if (!best || plan.turns > best.plan.turns) best = { moves, plan };
    if (plan.turns >= least) return { moves, plan };
  }
  return best!;
}
