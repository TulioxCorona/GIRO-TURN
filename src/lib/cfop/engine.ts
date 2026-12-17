// Herramientas de estado para el análisis: algoritmos con giros anchos, capas del medio y
// rotaciones, y comprobaciones que comparan cada sticker con el centro de su cara
// (así funcionan aunque el cubo esté rotado).
import { applyMove, parseMove, stickerGeometry, NORMAL, type V3, type Face } from '../cube-state';

const GEOM = Array.from({ length: 54 }, (_, i) => stickerGeometry(i));
const key = (p: V3, n: V3) => `${p.join(',')}|${n.join(',')}`;
const INDEX = new Map(GEOM.map((g, i) => [key(g.pos, g.normal), i]));
export const FACE_ORDER: Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];

function rotVec(v: V3, axis: number, q: number): V3 {
  let [x, y, z] = v;
  for (let t = 0; t < ((q % 4) + 4) % 4; t++) {
    if (axis === 0) [y, z] = [-z, y];
    else if (axis === 1) [x, z] = [z, -x];
    else [x, y] = [-y, x];
  }
  return [x, y, z];
}

/** Gira el cubo completo q cuartos (+90° con la regla de la mano derecha) sobre el eje x, y o z. */
export function rotateWhole(state: string, axis: number, q: number): string {
  const out = state.split('');
  for (let i = 0; i < 54; i++) {
    const g = GEOM[i];
    out[INDEX.get(key(rotVec(g.pos, axis, q), rotVec(g.normal, axis, q)))!] = state[i];
  }
  return out.join('');
}

// Rotaciones como giros: x como R, y como U, z como F (horario visto desde esa cara = -90°).
const ROT: Record<string, [number, number]> = { x: [0, -1], y: [1, -1], z: [2, -1] };

/** Aplica un token de algoritmo: caras, anchos (r o Rw), capas del medio (M E S) y rotaciones (x y z). */
function applyToken(state: string, tok: string): string {
  const m = /^([URFDLBurfdlbMESxyz])(w?)(2|'|2'|)$/.exec(tok);
  if (!m) throw new Error('Giro no reconocido: ' + tok);
  let [, base, w, suf] = m;
  const n = suf.startsWith('2') ? 2 : suf === "'" ? 3 : 1; // cuartos en sentido horario
  if (w) base = base.toLowerCase();
  const rep = (s: string, f: (s: string) => string) => { for (let i = 0; i < n; i++) s = f(s); return s; };
  const face = (f: string) => (s: string) => applyMove(s, parseMove(f)!);
  const rot = (r: string, inv = false) => (s: string) => rotateWhole(s, ROT[r][0], inv ? -ROT[r][1] : ROT[r][1]);
  const seq = (...fs: ((s: string) => string)[]) => (s: string) => fs.reduce((a, f) => f(a), s);
  switch (base) {
    case 'U': case 'R': case 'F': case 'D': case 'L': case 'B': return rep(state, face(base));
    case 'x': case 'y': case 'z': return rep(state, rot(base));
    // Anchos: la cara opuesta en sentido contrario más la rotación (r = L x, l = R x', …)
    case 'r': return rep(state, seq(face('L'), rot('x')));
    case 'l': return rep(state, seq(face('R'), rot('x', true)));
    case 'u': return rep(state, seq(face('D'), rot('y')));
    case 'd': return rep(state, seq(face('U'), rot('y', true)));
    case 'f': return rep(state, seq(face('B'), rot('z')));
    case 'b': return rep(state, seq(face('F'), rot('z', true)));
    // Capas del medio: M sigue a L, E sigue a D, S sigue a F
    case 'M': return rep(state, seq(face('R'), face("L'"), rot('x', true)));
    case 'E': return rep(state, seq(face('U'), face("D'"), rot('y', true)));
    case 'S': return rep(state, seq(face("F'"), face('B'), rot('z')));
  }
  return state;
}

export function applyAlg(state: string, alg: string): string {
  return alg.trim().split(/\s+/).filter(Boolean).reduce(applyToken, state);
}

function invertToken(t: string) {
  if (t.endsWith("2'")) return t.slice(0, -1);
  if (t.endsWith('2')) return t;
  return t.endsWith("'") ? t.slice(0, -1) : t + "'";
}
export function invertAlg(alg: string) {
  return alg.trim().split(/\s+/).filter(Boolean).reverse().map(invertToken).join(' ');
}

// ---------- Piezas ----------

export interface Cubie { pos: V3; stickers: number[] }
export const CUBIES: Cubie[] = (() => {
  const map = new Map<string, Cubie>();
  GEOM.forEach((g, i) => {
    const k = g.pos.join(',');
    if (!map.has(k)) map.set(k, { pos: g.pos, stickers: [] });
    map.get(k)!.stickers.push(i);
  });
  return [...map.values()];
})();

/** Color del centro de la cara donde está el sticker i. */
export const centerOf = (state: string, i: number) => state[Math.floor(i / 9) * 9 + 4];
export const stickerOk = (state: string, i: number) => state[i] === centerOf(state, i);
export const cubieOk = (state: string, c: Cubie) => c.stickers.every((i) => stickerOk(state, i));

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nonzero = (p: V3) => p.filter((v) => v !== 0).length;

/** Caras (por dirección) y piezas que forman la cruz, los pares de F2L y la última capa. */
export function layout(crossFace: Face) {
  const n = NORMAL[crossFace];
  const edges = CUBIES.filter((c) => nonzero(c.pos) === 2);
  const corners = CUBIES.filter((c) => nonzero(c.pos) === 3);
  const cross = edges.filter((c) => dot(c.pos, n) === 1);
  // Cada par: la esquina de la capa de la cruz y la arista de en medio que va encima.
  const pairs = corners.filter((c) => dot(c.pos, n) === 1).map((corner) => {
    const mid = corner.pos.map((v, i) => (n[i] !== 0 ? 0 : v)) as V3;
    const edge = edges.find((e) => e.pos.every((v, i) => v === mid[i]))!;
    return { corner, edge };
  });
  const opposite = FACE_ORDER.find((f) => dot(NORMAL[f], n) === -1)!;
  return { cross, pairs, opposite };
}

export type { Face };
