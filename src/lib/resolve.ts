// Giros de una resolución, revisados contra el cubo real.
//
// Se conoce el estado al empezar y que al final quedó resuelto. Si los giros grabados no llevan de
// uno a otro es que por Bluetooth se perdió alguno (o se guardó repetido). Aquí se busca cuál:
//   - uno o dos giros perdidos en cualquier lugar,
//   - hasta cuatro perdidos juntos (un corte breve de la señal),
//   - uno guardado de más.
// La coincidencia tiene que ser exacta en las 54 calcomanías, así que no hay reparaciones "por suerte".
import { SOLVED, FACES, applyMove, applyMoves, parseMove, invertMove, isSolved } from './cube-state';
import { monotonic } from './timing';
import type { Solve } from './stats';

export interface Resolved {
  names: string[];
  times: number[];
  /** Estado antes de cada giro, y el final (names.length + 1). */
  states: string[];
  /** exact: cuadra tal cual. repaired: se recuperaron giros. guess: solo se sabe el final. */
  status: 'exact' | 'repaired' | 'guess';
  /** Posiciones (en names) de los giros que se agregaron. */
  added: number[];
  /** Solo en 'guess': los estados contados desde el inicio real, válidos hasta el giro perdido. */
  forward: string[] | null;
}

export const TURNS = FACES.flatMap((f) => [f, f + '2', f + "'"]);
const N = 54;
const IDENT = Array.from({ length: N }, (_, i) => String.fromCharCode(48 + i)).join('');
/** after[i] = before[P[i]] */
const PERM = new Map<string, Uint8Array>(TURNS.map((m) => {
  const a = applyMove(IDENT, parseMove(m)!);
  return [m, Uint8Array.from({ length: N }, (_, i) => a.charCodeAt(i) - 48)];
}));
const act = (s: string, p: Uint8Array) => { let o = ''; for (let i = 0; i < N; i++) o += s[p[i]]; return o; };
const compose = (a: Uint8Array, b: Uint8Array) => { const o = new Uint8Array(N); for (let i = 0; i < N; i++) o[i] = a[b[i]]; return o; };

const run = (start: string, names: string[]) => {
  const out = [start];
  for (const m of names) out.push(act(out[out.length - 1], PERM.get(m)!));
  return out;
};

interface Edit { insert: { at: number; moves: string[] }[]; remove?: number }

/** Busca el cambio más chico que hace que los giros lleven de `start` a resuelto. */
function findEdit(start: string, names: string[], times: number[]): Edit | null {
  const n = names.length;
  const f = run(start, names);
  const b = new Array<string>(n + 1);
  b[n] = SOLVED;
  for (let i = n - 1; i >= 0; i--) b[i] = act(b[i + 1], PERM.get(invertMove(names[i]))!);
  // Entre lugares equivalentes se prefiere el hueco de tiempo más grande: ahí faltó algo.
  const gap = (k: number) => (k >= n ? 0 : times[k] - (k ? times[k - 1] : 0));

  // Uno de más. Quitar un giro equivale a agregar su inverso al lado, así que hay que decidir:
  // solo es un repetido si está pegado a otro igual; si no, lo que falta es el inverso.
  for (let j = n - 1; j >= 0; j--) if (f[j] === b[j + 1] && (names[j - 1] === names[j] || names[j + 1] === names[j])) return { insert: [], remove: j };

  // Uno perdido
  let best: { k: number; m: string } | null = null;
  for (let k = 0; k <= n; k++) for (const m of TURNS) if (act(f[k], PERM.get(m)!) === b[k] && (!best || gap(k) > gap(best.k))) best = { k, m };
  if (best) return { insert: [{ at: best.k, moves: [best.m] }] };
  // Dos perdidos en lugares distintos: se comparan los estados finales de "falta uno en k" y "sobra el otro en l"
  const rest = new Array<Uint8Array>(n + 1);
  rest[n] = Uint8Array.from({ length: N }, (_, i) => i);
  for (let k = n - 1; k >= 0; k--) rest[k] = compose(PERM.get(names[k])!, rest[k + 1]);
  const ends = new Map<string, { k: number; m: string }[]>();
  for (let k = 0; k <= n; k++) for (const m of TURNS) {
    const e = act(f[k], compose(PERM.get(m)!, rest[k]));
    const l = ends.get(e); if (l) l.push({ k, m }); else ends.set(e, [{ k, m }]);
  }
  let two: { a: { k: number; m: string }; b: { k: number; m: string }; g: number } | null = null;
  for (let l = 0; l <= n; l++) for (const m of TURNS) {
    for (const a of ends.get(act(b[l], compose(PERM.get(invertMove(m))!, rest[l]))) ?? []) {
      if (a.k > l) continue;
      const g = gap(a.k) + gap(l);
      if (!two || g > two.g) two = { a, b: { k: l, m }, g };
    }
  }
  if (two) {
    return two.a.k === two.b.k
      ? { insert: [{ at: two.a.k, moves: [two.a.m, two.b.m] }] }
      : { insert: [{ at: two.a.k, moves: [two.a.m] }, { at: two.b.k, moves: [two.b.m] }] };
  }

  // Tres o cuatro perdidos juntos: se avanza 2 desde un lado y 2 desde el otro
  let burst: { k: number; moves: string[] } | null = null;
  for (let k = 0; k <= n; k++) {
    const reach = (s: string) => {
      const m2 = new Map<string, string[]>([[s, []]]);
      for (const x of TURNS) {
        const s1 = act(s, PERM.get(x)!);
        if (!m2.has(s1)) m2.set(s1, [x]);
        for (const y of TURNS) if (y[0] !== x[0]) { const s2 = act(s1, PERM.get(y)!); if (!m2.has(s2)) m2.set(s2, [x, y]); }
      }
      return m2;
    };
    const A = reach(f[k]);
    for (const [s, back] of reach(b[k])) {
      const fw = A.get(s); if (!fw) continue;
      const moves = [...fw, ...back.map(invertMove).reverse()];
      if (!burst || moves.length < burst.moves.length || (moves.length === burst.moves.length && gap(k) > gap(burst.k))) burst = { k, moves };
    }
  }
  return burst ? { insert: [{ at: burst.k, moves: burst.moves }] } : null;
}

/** Calcomanías que ya coinciden con el centro de su cara. */
const placed = (s: string) => { let c = 0; for (let i = 0; i < N; i++) if (s[i] === s[Math.floor(i / 9) * 9 + 4]) c++; return c; };

function applyEdit(start: string, names: string[], times: number[], e: Edit) {
  const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
  const pace = Math.max(40, gaps[gaps.length >> 1] || 120);
  // Estado real justo antes del hueco (contando los giros recuperados más atrás) y después de llenarlo
  const before = (at: number) => {
    const seq: string[] = [];
    for (let i = 0; i <= at; i++) {
      for (const x of e.insert) if (x.at === i && i < at) seq.push(...x.moves);
      if (i < at && i !== e.remove) seq.push(names[i]);
    }
    return run(start, seq).pop()!;
  };
  const after = (at: number, moves: string[]) => run(before(at), moves).pop()!;
  const nn = [...names], tt = [...times], isNew = names.map(() => false);
  if (e.remove != null) { nn.splice(e.remove, 1); tt.splice(e.remove, 1); isNew.splice(e.remove, 1); }
  for (const { at, moves } of [...e.insert].sort((a, b) => b.at - a.at)) {
    // ¿A qué hora fue? Si el giro terminaba algo (deja más piezas en su lugar) va pegado al anterior;
    // si empezaba lo siguiente, pegado al que sigue. Así no se parte a la mitad una pausa entre fases.
    const t0 = at > 0 ? tt[at - 1] : 0;
    const t1 = at < tt.length ? tt[at] : t0 + pace * moves.length;
    const step = Math.min(pace, (t1 - t0) / (moves.length + 1));
    const ends = at >= tt.length || placed(after(at, moves)) > placed(before(at));
    const when = moves.map((_, i) => Math.round(ends ? t0 + step * (i + 1) : t1 - step * (moves.length - i)));
    nn.splice(at, 0, ...moves);
    tt.splice(at, 0, ...when);
    isNew.splice(at, 0, ...moves.map(() => true));
  }
  return { names: nn, times: tt, added: isNew.flatMap((x, i) => (x ? [i] : [])) };
}

const cache = new Map<string, Resolved>();

export function resolveSolve(solve: Solve): Resolved {
  const k = `${solve.id}|${solve.penalty === 'dnf'}`;
  let r = cache.get(k);
  if (!r) { r = compute(solve); cache.set(k, r); }
  return r;
}

function compute(solve: Solve): Resolved {
  const names = (solve.moves ?? []).map(([m]) => m);
  const times = monotonic((solve.moves ?? []).map(([, t]) => t));
  const starts: string[] = [];
  if (solve.start) starts.push(solve.start);
  // Resoluciones viejas (sin estado grabado): el cubo empezó con la mezcla
  if (solve.smart && solve.scramble) starts.push(applyMoves(SOLVED, solve.scramble));
  for (const s of starts) {
    const states = run(s, names);
    if (isSolved(states[names.length])) return { names, times, states, status: 'exact', added: [], forward: null };
  }
  // Un DNF puede no haber terminado de verdad: ahí no se inventa nada
  if (solve.penalty !== 'dnf' && names.length) {
    for (const s of starts) {
      const e = findEdit(s, names, times);
      if (!e) continue;
      const x = applyEdit(s, names, times, e);
      const states = run(s, x.names);
      if (isSolved(states[x.names.length])) return { ...x, states, status: 'repaired', forward: null };
    }
  }
  const back = applyMoves(SOLVED, names.map(invertMove).reverse().join(' '));
  return { names, times, states: run(back, names), status: 'guess', added: [], forward: starts.length ? run(starts[0], names) : null };
}

/**
 * Giros como los cuenta un cubero: el cubo manda cada cuarto por separado, así que R R es un solo R2.
 * También junta los de una capa del medio intercalada (R L' R L' = M2: R2 y L2).
 */
export function countTurns(names: string[]): number {
  const AXIS: Record<string, string> = { U: 'y', D: 'y', R: 'x', L: 'x', F: 'z', B: 'z' };
  let total = 0, axis = '';
  let quarters: Record<string, number> = {};
  const flush = () => { for (const q of Object.values(quarters)) total += Math.ceil(q / 2); quarters = {}; };
  for (const m of names) {
    if (AXIS[m[0]] !== axis) { flush(); axis = AXIS[m[0]]; }
    const key = m[0] + (m.endsWith("'") ? "'" : '');
    if (m.endsWith('2')) total++;
    else quarters[key] = (quarters[key] ?? 0) + 1;
  }
  flush();
  return total;
}
const turnCache = new WeakMap<object, number>();
/** Giros de una resolución guardada (0 si no se midió con el cubo). */
export function turnsOf(s: Solve): number {
  if (!s.moves?.length) return 0;
  let n = turnCache.get(s.moves);
  if (n == null) { n = countTurns(resolveSolve(s).names); turnCache.set(s.moves, n); }
  return n;
}
