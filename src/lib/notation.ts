// Notación según cómo sostienes el cubo. Internamente todo usa el esquema estándar
// (U blanco, F verde); en pantalla, U es el color que elegiste arriba y F el de al frente.
// Ejemplo: amarillo arriba y verde al frente → un giro de la cara amarilla se muestra como U.
import * as THREE from 'three';
import { frameFor } from './cube3d';
import { NORMAL, type Face } from './cube-state';
import { settings } from './settings.svelte';

const DIRS: [Face, THREE.Vector3][] = [
  ['U', new THREE.Vector3(0, 1, 0)], ['D', new THREE.Vector3(0, -1, 0)],
  ['R', new THREE.Vector3(1, 0, 0)], ['L', new THREE.Vector3(-1, 0, 0)],
  ['F', new THREE.Vector3(0, 0, 1)], ['B', new THREE.Vector3(0, 0, -1)],
];

let key = '';
let map: Record<string, Face> = {};

function table() {
  const k = settings.v.top + settings.v.front;
  if (k !== key) {
    key = k;
    const q = frameFor(settings.v.top as Face, settings.v.front as Face);
    map = {};
    for (const f of ['U', 'R', 'F', 'D', 'L', 'B'] as Face[]) {
      const v = new THREE.Vector3(...NORMAL[f]).applyQuaternion(q);
      map[f] = DIRS.find(([, d]) => d.dot(v) > 0.5)![0];
    }
  }
  return map;
}

/** Giro interno ("D'") → como lo verás con tu orientación ("U'"). */
export function shown(move: string): string {
  if (!move) return move;
  const t = table();
  return (t[move[0]] ?? move[0]) + move.slice(1);
}

/** Una secuencia completa (mezclas). */
export function shownSeq(seq: string): string {
  return seq.split(' ').map(shown).join(' ');
}

/** Al revés: cara como la ves tú ("U" = tu color de arriba) → cara interna del cubo. */
export function toCubeFace(face: string): Face {
  const t = table();
  return (Object.keys(t).find((k) => t[k] === face) ?? face) as Face;
}

const frames = new Map<string, Record<string, Face>>();
/** Como `shown`, pero sosteniendo el cubo con otro color arriba y otro al frente. */
export function shownIn(move: string, top: Face, front: Face): string {
  const k = top + front;
  let t = frames.get(k);
  if (!t) {
    const q = frameFor(top, front);
    t = {};
    for (const f of ['U', 'R', 'F', 'D', 'L', 'B'] as Face[]) {
      const v = new THREE.Vector3(...NORMAL[f]).applyQuaternion(q);
      t[f] = DIRS.find(([, d]) => d.dot(v) > 0.5)![0];
    }
    frames.set(k, t);
  }
  return (t[move[0]] ?? move[0]) + move.slice(1);
}
