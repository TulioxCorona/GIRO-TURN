// Convierte un algoritmo (con anchos, capas del medio y rotaciones) en pasos que el cubo 3D
// sabe animar: caras que giran + una rotación del cubo completo, todo a la vez.
import * as THREE from 'three';
import { applyAlg } from './cfop/engine';
import type { Face } from './cube-state';

export interface Step {
  token: string;
  faces: [Face, number][];          // cara y cuartos (horario = 1)
  rot: { axis: number; q: number } | null; // q cuartos con la regla de la mano derecha
}

// Equivalencias (las mismas que usa el motor): r = L + x, M = R L' x', …
const DEF: Record<string, { faces: [Face, number][]; rot: [number, number] | null }> = {
  U: { faces: [['U', 1]], rot: null }, R: { faces: [['R', 1]], rot: null }, F: { faces: [['F', 1]], rot: null },
  D: { faces: [['D', 1]], rot: null }, L: { faces: [['L', 1]], rot: null }, B: { faces: [['B', 1]], rot: null },
  x: { faces: [], rot: [0, -1] }, y: { faces: [], rot: [1, -1] }, z: { faces: [], rot: [2, -1] },
  r: { faces: [['L', 1]], rot: [0, -1] }, l: { faces: [['R', 1]], rot: [0, 1] },
  u: { faces: [['D', 1]], rot: [1, -1] }, d: { faces: [['U', 1]], rot: [1, 1] },
  f: { faces: [['B', 1]], rot: [2, -1] }, b: { faces: [['F', 1]], rot: [2, 1] },
  M: { faces: [['R', 1], ['L', -1]], rot: [0, 1] },
  E: { faces: [['U', 1], ['D', -1]], rot: [1, 1] },
  S: { faces: [['F', -1], ['B', 1]], rot: [2, -1] },
};

export function stepsOf(alg: string): Step[] {
  return alg.trim().split(/\s+/).filter(Boolean).map((tok) => {
    const m = /^([URFDLBurfdlbMESxyz])(w?)(2|'|2'|)$/.exec(tok)!;
    let base = m[1];
    if (m[2]) base = base.toLowerCase();
    const n = m[3].startsWith('2') ? 2 : m[3] === "'" ? -1 : 1;
    const d = DEF[base];
    return {
      token: tok,
      faces: d.faces.map(([f, q]) => [f, q * n] as [Face, number]),
      rot: d.rot ? { axis: d.rot[0], q: d.rot[1] * n } : null,
    };
  });
}

const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

/** Pose de un paso a medio camino (e de 0 a 1): capas girando y rotación parcial del cubo. */
export function partial(step: Step, e: number): { turning: [Face, number][]; orient: THREE.Quaternion } {
  const turning = step.faces.map(([f, q]) => [f, -q * (Math.PI / 2) * e] as [Face, number]);
  const orient = step.rot ? new THREE.Quaternion().setFromAxisAngle(AX[step.rot.axis], step.rot.q * (Math.PI / 2) * e) : new THREE.Quaternion();
  return { turning, orient };
}

export function apply(state: string, step: Step) { return applyAlg(state, step.token); }
