// Capas del medio (M, E, S). El cubo GAN las reporta como dos caras opuestas girando a la vez
// (un M llega como L' + R). Visto con la cámara fija, eso hace "voltear" el cubo entero.
// Aquí se detectan esos pares para compensar la vista: así se ve girar la capa del medio.
import * as THREE from 'three';
import { NORMAL, parseMove, type Face } from './cube-state';

/** Ventana para considerar que dos giros opuestos son una capa del medio. */
export const SLICE_WINDOW = 150;

/** Giro con signo de una cara alrededor del eje positivo (x, y o z): -1, 1 o 0 si es doble. */
function signedAbout(move: string): { axis: number; dir: number } | null {
  const p = parseMove(move);
  if (!p || Math.abs(p.quarters) !== 1) return null;
  const n = NORMAL[p.face];
  const axis = n[0] ? 0 : n[1] ? 1 : 2;
  const sign = n[axis];
  // Horario visto desde la cara = -90° alrededor de su normal
  return { axis, dir: -p.quarters * sign };
}

/** ¿b junto con a forman una capa del medio? (caras opuestas girando en el mismo sentido) */
export function isSlicePair(a: string, b: string) {
  const fa = parseMove(a)?.face, fb = parseMove(b)?.face;
  if (!fa || !fb) return false;
  const na = NORMAL[fa], nb = NORMAL[fb];
  if (na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2] !== -1) return false;
  const sa = signedAbout(a), sb = signedAbout(b);
  return !!sa && !!sb && sa.axis === sb.axis && sa.dir === sb.dir;
}

/** Giro de la vista que deshace el giro de las dos caras externas. */
export function compensation(move: string, fraction = 1): THREE.Quaternion {
  const s = signedAbout(move)!;
  const axis = new THREE.Vector3(s.axis === 0 ? 1 : 0, s.axis === 1 ? 1 : 0, s.axis === 2 ? 1 : 0);
  return new THREE.Quaternion().setFromAxisAngle(axis, -s.dir * (Math.PI / 2) * fraction);
}

/** Índices j donde el giro j forma una capa del medio con el j-1. */
export function slicePairs(moves: string[], times: number[]): Set<number> {
  const out = new Set<number>();
  for (let j = 1; j < moves.length; j++) {
    if (out.has(j - 1)) continue;
    if (times[j] - times[j - 1] <= SLICE_WINDOW && isSlicePair(moves[j - 1], moves[j])) out.add(j);
  }
  return out;
}

/** Compensación acumulada de los pares que terminaron antes del giro `idx`. */
export function sliceBefore(moves: string[], pairs: Set<number>, idx: number): THREE.Quaternion {
  const q = new THREE.Quaternion();
  for (const j of pairs) if (j < idx) q.multiply(compensation(moves[j]));
  return q;
}

export type { Face };
