// Cálculos para dibujar casos de 3x3 y 2x2 a partir del algoritmo.
import { SOLVED } from './cube-state';
import { CUBIES } from './cfop/engine';
import { ollPattern } from './cfop/cases';
import { caseFor } from './pll/core';

// Con los centros en su lugar: un algoritmo con rotaciones (y, x) se dibuja como lo sostienes antes de empezar
const caseState = caseFor;

/** 21 valores: 9 de arriba y 3 por lado (F, R, B, L). */
export function ollOf(alg: string): boolean[] { return ollPattern(caseState(alg)); }

/** Celda (0–8) de la cuadrícula de arriba para una pieza de la capa y = layer. */
const cell = (pos: number[]) => (pos[2] + 1) * 3 + (pos[0] + 1);

/**
 * Flechas de la capa: [desde, hacia] en celdas de 3x3 (0 = atrás a la izquierda).
 * Una pieza en `desde` termina en `hacia` al hacer el algoritmo.
 */
export function arrowsOf(alg: string, layer = 1): [number, number][] {
  // Si el algoritmo no termina alineado, las flechas se hacen con el giro de arriba que falta: así solo
  // aparecen las piezas que de verdad cambian de lugar
  let best = arrowsFor(alg, layer);
  if (layer === 1) for (const u of ['U', 'U2', "U'"]) { const a = arrowsFor(`${alg} ${u}`, layer); if (a.length < best.length) best = a; }
  return best;
}
function arrowsFor(alg: string, layer: number): [number, number][] {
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
