// Utilidades del entrenador de PLL: estados con centros fijos (como los reporta el cubo GAN).
import { SOLVED, applyMove, parseMove } from '../cube-state';
import { applyAlg, invertAlg, rotateWhole } from '../cfop/engine';
import { pllKey } from '../cfop/cases';

/** Gira el cubo completo para que los centros queden en su lugar (U arriba, F al frente). */
export function canon(state: string): string {
  let s = state;
  for (let a = 0; a < 6; a++) {
    for (let b = 0; b < 4; b++) {
      if (s[4] === 'U' && s[22] === 'F') return s;
      s = rotateWhole(s, 1, 1);
    }
    s = rotateWhole(s, a % 2 ? 0 : 2, 1);
  }
  return s;
}

/** Estado del caso para un algoritmo: lo que hay que tener antes de hacerlo. */
export function caseFor(alg: string): string { return canon(applyAlg(SOLVED, invertAlg(alg))); }

/** ¿Resuelto salvo un giro de la capa de arriba? Devuelve ese giro ('' si ya está) o null. */
export function aufTo(state: string): string | null {
  const opts = ['', 'U', 'U2', "U'"];
  for (const u of opts) if ((u ? applyMove(state, parseMove(u)!) : state) === SOLVED) return u;
  return null;
}

/** ¿Es un PLL puro? (F2L intacto y la cara de arriba toda de su color) */
export function isPurePll(state: string): boolean {
  if (state.slice(0, 9) !== 'UUUUUUUUU') return false;
  // Todo salvo la primera fila de cada lado y la cara de arriba debe estar resuelto
  for (let f = 1; f < 6; f++) {
    for (let i = 0; i < 9; i++) {
      const idx = f * 9 + i;
      const top = f !== 3 && i < 3; // las caras laterales tienen su fila superior en la capa U
      if (!top && state[idx] !== SOLVED[idx]) return false;
    }
  }
  return true;
}

export const pllKeyOf = (state: string) => pllKey(state);

/** Cuántas veces seguidas hay que hacer el algoritmo para volver a resuelto (salvo un giro de U). */
export function orderOf(alg: string, max = 12): number {
  let s = SOLVED;
  for (let n = 1; n <= max; n++) {
    s = canon(applyAlg(s, alg));
    if (aufTo(s) !== null) return n;
  }
  return 0;
}
