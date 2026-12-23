// Qué pasó en un F2L practicado: en qué orden metiste los pares, cuánto tardó cada uno,
// cuántos giros llevó y cuál era la forma corta desde donde estabas.
import { layout } from '../cfop/engine';
import { FACES, stickerGeometry, type Face } from '../cube-state';
import { countTurns } from '../resolve';
import { crossOk, pairColors, pairSolutions, solvedPairs } from './solver';

/** Un giro (o una corrección del cubo, sin nombre) con el estado en que quedó. */
export interface Step { t: number; m: string | null; state: string }
export interface PairRow { pair: number; colors: [Face, Face]; time: number; turns: number; pause: number; short: string[]; from: string }

export function reviewPairs(face: Face, start: string, t0: number, log: Step[]): PairRow[] {
  const initial = solvedPairs(start, face);
  // Meter un par desarma otros por un momento: solo cuentan los instantes con la cruz completa,
  // y un par vale desde que queda puesto hasta el final (si lo sacaste para acomodar otro, cuenta después)
  const rest = log.map((s, i) => (crossOk(s.state, face) ? { i, on: solvedPairs(s.state, face) } : null)).filter((x) => x !== null);
  const ends: { pair: number; at: number }[] = [];
  for (let p = 0; p < 4; p++) {
    let at = initial.includes(p) ? -1 : NaN;
    for (const r of rest) { if (!r.on.includes(p)) { if (brokeForGood(rest, r.i, p)) at = NaN; } else if (Number.isNaN(at)) at = r.i; }
    if (Number.isNaN(at)) at = log.length - 1;
    if (at >= 0) ends.push({ pair: p, at });
  }
  ends.sort((a, b) => a.at - b.at);
  let a = -1;
  return ends.map((e) => {
    const from = a < 0 ? start : log[a].state, tA = a < 0 ? t0 : log[a].t;
    const names = log.slice(a + 1, e.at + 1).map((s) => s.m).filter((m): m is string => !!m);
    const row: PairRow = {
      pair: e.pair, colors: pairColors(face, e.pair), from,
      time: Math.max(0, log[e.at].t - tA), turns: countTurns(names),
      pause: a < 0 || e.at === a ? 0 : Math.max(0, log[a + 1].t - tA),
      short: crossOk(from, face) ? pairSolutions(from, face, e.pair, 1)[0] ?? [] : [],
    };
    a = e.at;
    return row;
  });
}
/** ¿El par p sigue suelto en dos descansos seguidos? Uno solo es el paso intermedio de meter otro. */
function brokeForGood(rest: { i: number; on: number[] }[], i: number, p: number): boolean {
  const k = rest.findIndex((r) => r.i === i);
  return !rest[k + 1] || !rest[k + 1].on.includes(p);
}

/** Tiempo parado: lo que pasa de tu ritmo en las pausas claramente largas (igual que en el análisis de fases). */
export function idleOf(t0: number, log: Step[]): number {
  const ts = [t0, ...log.filter((s) => s.m).map((s) => s.t)];
  const gaps = ts.slice(1).map((t, i) => t - ts[i]);
  const pace = [...gaps].sort((a, b) => a - b)[gaps.length >> 1] ?? 0;
  const long = Math.max(450, pace * 2.5);
  return gaps.reduce((a, g) => a + (g > long ? g - pace : 0), 0);
}

/** El mismo estado con la última capa en gris: para el F2L da igual cómo esté. */
export function grayTop(state: string, face: Face): string {
  const top = layout(face).opposite;
  // Una calcomanía es de la última capa si su pieza tiene el color de arriba
  const byCubie = new Map<string, number[]>();
  for (let i = 0; i < 54; i++) { const k = stickerGeometry(i).pos.join(); byCubie.set(k, [...(byCubie.get(k) ?? []), i]); }
  const out = state.split('');
  for (const st of byCubie.values()) if (st.length > 1 && st.some((i) => state[i] === top)) for (const i of st) out[i] = 'X';
  return out.join('');
}

const OPP: Record<Face, Face> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
/** Qué cara poner al frente para que una solución se haga con la derecha, la izquierda y el frente. */
export function bestFront(moves: string[], cross: Face, usual: Face): Face {
  const top = OPP[cross];
  const sides = FACES.filter((f) => f !== cross && f !== top);
  const cost = (front: Face) => {
    const back = OPP[front];
    let c = front === usual ? 0 : 0.5;
    for (const m of moves) c += m[0] === back ? 3 : m[0] === front ? 1 : 0;
    return c;
  };
  return [...sides].sort((a, b) => cost(a) - cost(b))[0];
}
