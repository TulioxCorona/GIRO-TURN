import * as THREE from 'three';
import { applyMoves, SOLVED, stickerGeometry, type Face } from './cube-state';
import { frameFor } from './cube3d';
import { settings } from './settings.svelte';

const AT: Record<string, [number, number]> = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };

/** Plantilla en cruz de la mezcla (12×9 calcomanías), como sostienes el cubo. */
export function netCells(scramble: string, state?: string): { x: number; y: number; c: string }[] {
  const st = state ?? applyMoves(SOLVED, scramble.replace(/\s+/g, ' ').trim());
  const q = frameFor(settings.v.top as Face, settings.v.front as Face);
  const out: { x: number; y: number; c: string }[] = [];
  for (let i = 0; i < 54; i++) {
    const g = stickerGeometry(i);
    const p = new THREE.Vector3(...g.pos).applyQuaternion(q);
    const n = new THREE.Vector3(...g.normal).applyQuaternion(q);
    const [x, y, z] = [Math.round(p.x), Math.round(p.y), Math.round(p.z)];
    let face: string, c: number, r: number;
    if (n.y > .5) { face = 'U'; c = x + 1; r = z + 1; }
    else if (n.y < -.5) { face = 'D'; c = x + 1; r = 1 - z; }
    else if (n.z > .5) { face = 'F'; c = x + 1; r = 1 - y; }
    else if (n.z < -.5) { face = 'B'; c = 1 - x; r = 1 - y; }
    else if (n.x > .5) { face = 'R'; c = 1 - z; r = 1 - y; }
    else { face = 'L'; c = z + 1; r = 1 - y; }
    const [fc, fr] = AT[face];
    out.push({ x: fc * 3 + c, y: fr * 3 + r, c: st[i] });
  }
  return out;
}
