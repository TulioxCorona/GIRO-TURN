// Línea de tiempo de una resolución, igual para la repetición en pantalla y para el video.
//
// - Estados: desde el estado real del cubo al empezar (si se guardó y cuadra con los giros).
// - Orientación: si se grabó el giroscopio, se usa tal cual: así las capas del medio (M, E, S),
//   los giros anchos (r, l…) y las rotaciones se ven como los hicieron tus manos.
// - Sin giroscopio (resoluciones viejas): los giros seguidos sobre un mismo eje se agrupan y se
//   elige el giro de vista que deja quietas la mayoría de las esquinas (un M no mueve esquinas).
import * as THREE from 'three';
import { SOLVED, NORMAL, applyMoves, applyMove, parseMove, invertMove, isSolved, stickerGeometry, type V3, type Face } from './cube-state';
import { monotonic } from './timing';
import type { Solve } from './stats';

export const ANIM = 90;          // ms que dura cada giro en pantalla
const GROUP_GAP = 200;           // ms máximos entre giros de un mismo eje para agruparlos

export interface Timeline {
  names: string[];
  times: number[];
  states: string[];
  end: number;                   // ms del último giro
  /** Fiel: arrancó del estado real grabado. */
  trustedStart: boolean;
  /** Orientación del giroscopio en el instante t (null si no se grabó). */
  orientAt: ((t: number) => THREE.Quaternion) | null;
  /** Giro de vista que compensa capas del medio (solo sin giroscopio). */
  sliceAt: (t: number) => THREE.Quaternion;
  /** Cuántos giros ya empezaron en el instante t. */
  indexAt: (t: number) => number;
  /** Lo que se dibuja en el instante t: estado base, capas a medio girar y giro de vista. */
  poseAt: (t: number) => Pose;
}

export interface Pose {
  state: string;
  turning: [Face, number][];
  slice: THREE.Quaternion;
  /** Giros que ya cuentan (para el contador y las fichas). */
  count: number;
  key: string;
}

// ---------- Rotar un estado completo (para comparar esquinas) ----------

const GEOM = Array.from({ length: 54 }, (_, i) => stickerGeometry(i));
const key = (p: V3, n: V3) => `${p.join(',')}|${n.join(',')}`;
const INDEX = new Map(GEOM.map((g, i) => [key(g.pos, g.normal), i]));
const CORNERS = GEOM.map((g, i) => (g.pos.every((c) => c !== 0) ? i : -1)).filter((i) => i >= 0);

function rotVec(v: V3, axis: number, q: number): V3 {
  let [x, y, z] = v;
  for (let t = 0; t < ((q % 4) + 4) % 4; t++) {
    if (axis === 0) [y, z] = [-z, y];
    else if (axis === 1) [x, z] = [z, -x];
    else [x, y] = [-y, x];
  }
  return [x, y, z];
}

/** El estado visto con todo el cubo girado q cuartos (regla de la mano derecha) sobre el eje. */
function rotateWhole(state: string, axis: number, q: number): string {
  const out = state.split('');
  for (let i = 0; i < 54; i++) {
    const g = GEOM[i];
    out[INDEX.get(key(rotVec(g.pos, axis, q), rotVec(g.normal, axis, q)))!] = state[i];
  }
  return out.join('');
}

const cornerDiff = (a: string, b: string) => CORNERS.reduce((n, i) => n + (a[i] !== b[i] ? 1 : 0), 0);

const axisOf = (m: string) => {
  const n = NORMAL[parseMove(m)!.face];
  return n[0] ? 0 : n[1] ? 1 : 2;
};

const axisVec = (a: number) => new THREE.Vector3(a === 0 ? 1 : 0, a === 1 ? 1 : 0, a === 2 ? 1 : 0);
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

// ---------- Construcción ----------

export function buildTimeline(solve: Solve): Timeline {
  const names = (solve.moves ?? []).map(([m]) => m);
  const times = monotonic((solve.moves ?? []).map(([, t]) => t));

  // Estado inicial: el real si cuadra (sus giros llegan a resuelto); si no, deducido desde el final.
  const trustedStart = !!solve.start && isSolved(applyMoves(solve.start, names.join(' ')));
  const start = trustedStart ? solve.start! : applyMoves(SOLVED, names.map(invertMove).reverse().join(' '));
  const states = [start];
  for (const m of names) states.push(applyMove(states[states.length - 1], parseMove(m)!));
  const end = times[times.length - 1] ?? solve.time;


  // ----- Modo fiel (como csTimer): cada giro que reportó el cubo, uno tras otro, vista fija. -----
  // Nada se adivina: no se deducen capas del medio ni giros anchos, así el dibujo siempre
  // coincide con lo que el cubo registró. Si giraste muy rápido, las animaciones se acortan
  // (hasta 35 ms) y, si aun así no caben, se recorren un poco para no saltarse ninguna.
  const shows: number[] = [];   // cuándo empieza a dibujarse cada giro
  const durs: number[] = [];    // cuánto dura su animación
  for (let i = 0; i < names.length; i++) {
    const gap = i + 1 < times.length ? times[i + 1] - times[i] : ANIM;
    const d = Math.max(35, Math.min(ANIM, gap));
    const s0 = Math.max(times[i], i ? shows[i - 1] + durs[i - 1] : 0);
    shows.push(s0); durs.push(d);
  }
  const shownEnd = names.length ? shows[names.length - 1] + durs[names.length - 1] : end;
  const idxShown = (t: number) => { let k = 0; while (k < shows.length && shows[k] <= t) k++; return k; };
  const still = new THREE.Quaternion();
  const sliceAt = () => still;

  const poseAt = (t: number): Pose => {
    const k = idxShown(t);
    if (k > 0 && t < shows[k - 1] + durs[k - 1]) {
      const e = ease((t - shows[k - 1]) / durs[k - 1]);
      const p = parseMove(names[k - 1])!;
      const turning: [Face, number][] = [[p.face, -p.quarters * (Math.PI / 2) * e]];
      return { state: states[k - 1], turning, slice: still, count: k, key: `${k - 1}|${e.toFixed(3)}` };
    }
    return { state: states[k], turning: [], slice: still, count: k, key: `${k}|` };
  };

  // La orientación del giroscopio no se dibuja directo (temblaría): ya quedó reflejada en los grupos.
  return { names, times: shows, states, end: Math.max(end, shownEnd), trustedStart, orientAt: null, sliceAt, indexAt: idxShown, poseAt };
}
