// Cruz óptima: tabla de distancias exacta para las 4 aristas de la cruz de cualquier color.
// Estado = dónde está la calcomanía del color de la cruz de cada una de sus 4 aristas
// (24 posibles: 12 aristas × 2 orientaciones) → 24⁴ = 331 776 estados, calculados una vez.
import { SOLVED, FACES, applyMove, parseMove, type Face } from '../cube-state';

// Aristas como pares de calcomanías (orden URFDLB, 0-53)
const EDGES: [number, number][] = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const STICKER = new Map<number, number>();   // calcomanía → id 0..23
EDGES.forEach(([a, b], e) => { STICKER.set(a, e * 2); STICKER.set(b, e * 2 + 1); });
const FACELET = EDGES.flatMap(([a, b]) => [a, b]);   // id → calcomanía
const other = (id: number) => id ^ 1;

export const MOVES = FACES.flatMap((f) => [f, f + '2', f + "'"]);
// Permutación de las 24 calcomanías de arista para cada giro
const PERM: number[][] = MOVES.map((m) => {
  const ident = Array.from({ length: 54 }, (_, i) => String.fromCharCode(48 + i)).join('');
  const after = applyMove(ident, parseMove(m)!);
  const to = new Array(24);
  for (let p = 0; p < 54; p++) {
    const from = after.charCodeAt(p) - 48;
    const id = STICKER.get(from);
    if (id !== undefined) to[id] = STICKER.get(p)!;
  }
  return to;
});

const FLAT = Uint8Array.from(PERM.flat());

export const OPP: Record<Face, Face> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };

interface Table { goal: number[]; pieces: Face[]; dist: Uint8Array }
const tables = new Map<Face, Table>();

const enc = (s: number[]) => ((s[0] * 24 + s[1]) * 24 + s[2]) * 24 + s[3];
function dec(n: number): number[] { const d = n % 24; n = (n - d) / 24; const c = n % 24; n = (n - c) / 24; const b = n % 24; return [(n - b) / 24, b, c, d]; }

/** Tabla de la cruz del color X (se calcula la primera vez, ~50 ms). */
function tableFor(x: Face): Table {
  let t = tables.get(x);
  if (t) return t;
  // Las 4 aristas con el color X: en resuelto, dónde está su calcomanía X
  const pieces: Face[] = [], goal: number[] = [];
  for (let id = 0; id < 24; id++) {
    if (SOLVED[FACELET[id]] === x) { pieces.push(SOLVED[FACELET[other(id)]] as Face); goal.push(id); }
  }
  const dist = new Uint8Array(331776).fill(255);
  // Una sola cola con los 190 080 estados posibles; los cuatro lugares se sacan de la clave sin crear listas
  const queue = new Int32Array(190080);
  let head = 0, tail = 1;
  queue[0] = enc(goal);
  dist[queue[0]] = 0;
  while (head < tail) {
    const n = queue[head++], d = dist[n] + 1;
    const e = n % 24, c = ((n / 24) | 0) % 24, b = ((n / 576) | 0) % 24, a = (n / 13824) | 0;
    for (let m = 0; m < 18; m++) {
      const o = m * 24;
      const k = ((FLAT[o + a] * 24 + FLAT[o + b]) * 24 + FLAT[o + c]) * 24 + FLAT[o + e];
      if (dist[k] === 255) { dist[k] = d; queue[tail++] = k; }
    }
  }
  t = { goal, pieces, dist };
  tables.set(x, t);
  return t;
}

/** Estado de la cruz X a partir de las 54 calcomanías. */
function stateOf(facelets: string, x: Face): number[] {
  const t = tableFor(x);
  const s = new Array(4);
  for (let id = 0; id < 24; id++) {
    if (facelets[FACELET[id]] !== x) continue;
    const mate = facelets[FACELET[other(id)]] as Face;
    s[t.pieces.indexOf(mate)] = id;
  }
  return s;
}

/** Giros mínimos para la cruz del color X. */
export function crossDepth(facelets: string, x: Face): number {
  return tableFor(x).dist[enc(stateOf(facelets, x))];
}

/** ¿La cruz del color X está hecha? (las 4 aristas en su lugar y bien orientadas) */
export function crossSolved(facelets: string, x: Face): boolean {
  return crossDepth(facelets, x) === 0;
}

/** Hasta `max` soluciones óptimas distintas (giros internos del cubo). */
export function crossSolutions(facelets: string, x: Face, max = 3): string[][] {
  const t = tableFor(x);
  const start = stateOf(facelets, x);
  const depth = t.dist[enc(start)];
  const out: string[][] = [];
  const path: string[] = [];
  const order = 'URFDLB';
  function go(s: number[], left: number, prev: string) {
    if (out.length >= max) return;
    if (left === 0) { out.push([...path]); return; }
    for (let i = 0; i < 18; i++) {
      const f = MOVES[i][0];
      if (f === prev) continue;
      // Caras opuestas conmutan: solo se permite un orden para no repetir soluciones
      if (OPP[f as Face] === prev && order.indexOf(f) < order.indexOf(prev)) continue;
      const p = PERM[i];
      const n = [p[s[0]], p[s[1]], p[s[2]], p[s[3]]];
      if (t.dist[enc(n)] !== left - 1) continue;
      path.push(MOVES[i]); go(n, left - 1, f); path.pop();
    }
  }
  go(start, depth, '');
  return out;
}

/** Las 6 cruces: giros mínimos de cada color (para el modo neutral). */
export function allDepths(facelets: string): Record<Face, number> {
  return Object.fromEntries(FACES.map((f) => [f, crossDepth(facelets, f)])) as Record<Face, number>;
}
