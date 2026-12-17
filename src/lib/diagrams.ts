// Cálculos para dibujar casos de 3x3 y 2x2 a partir del algoritmo.
import { SOLVED } from './cube-state';
import { applyAlg, invertAlg, CUBIES } from './cfop/engine';
import { withTop, ollPattern } from './cfop/cases';

const caseState = (alg: string) => withTop(applyAlg(SOLVED, invertAlg(alg)), SOLVED[4]);

/** 21 valores: 9 de arriba y 3 por lado (F, R, B, L). */
export function ollOf(alg: string): boolean[] { return ollPattern(caseState(alg)); }

/** Celda (0–8) de la cuadrícula de arriba para una pieza de la capa y = layer. */
const cell = (pos: number[]) => (pos[2] + 1) * 3 + (pos[0] + 1);

/**
 * Flechas de la capa: [desde, hacia] en celdas de 3x3 (0 = atrás a la izquierda).
 * Una pieza en `desde` termina en `hacia` al hacer el algoritmo.
 */
export function arrowsOf(alg: string, layer = 1): [number, number][] {
  const s = caseState(alg);
  const out: [number, number][] = [];
  const colors = (st: string, stickers: number[]) => stickers.map((i) => st[i]).sort().join('');
  const layerCubies = CUBIES.filter((c) => c.pos[1] === layer);
  for (const c of layerCubies) {
    const here = colors(s, c.stickers);
    const home = CUBIES.find((h) => colors(SOLVED, h.stickers) === here);
    if (home && home.pos.join() !== c.pos.join()) out.push([cell(c.pos), cell(home.pos)]);
  }
  return out;
}
