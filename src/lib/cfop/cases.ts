// Casos de OLL y PLL. Cada caso se reconoce por su patrón: el estado que deja deshacer su
// algoritmo, visto desde arriba y comparado en las 4 posiciones de la cara superior.
import { SOLVED } from '../cube-state';
import { applyAlg, invertAlg, rotateWhole, FACE_ORDER } from './engine';

export const OLL_ALGS: Record<string, string> = {
  '1': "R U2 R2 F R F' U2 R' F R F'",
  '2': "F R U R' U' F' f R U R' U' f'",
  '3': "f R U R' U' f' U' F R U R' U' F'",
  '4': "f R U R' U' f' U F R U R' U' F'",
  '5': "r' U2 R U R' U r",
  '6': "r U2 R' U' R U' r'",
  '7': "r U R' U R U2 r'",
  '8': "l' U' L U' L' U2 l",
  '9': "R U R' U' R' F R2 U R' U' F'",
  '10': "R U R' U R' F R F' R U2 R'",
  '11': "r U R' U R' F R F' R U2 r'",
  '12': "M' R' U' R U' R' U2 R U' R r'",
  '13': "F U R U' R2 F' R U R U' R'",
  '14': "R' F R U R' F' R F U' F'",
  '15': "l' U' l L' U' L U l' U l",
  '16': "r U r' R U R' U' r U' r'",
  '17': "F R' F' R2 r' U R U' R' U' M'",
  '18': "r U R' U R U2 r2 U' R U' R' U2 r",
  '19': "r' R U R U R' U' M' R' F R F'",
  '20': "r U R' U' M2 U R U' R' U' M'",
  '21': "R U2 R' U' R U R' U' R U' R'",
  '22': "R U2 R2 U' R2 U' R2 U2 R",
  '23': "R2 D' R U2 R' D R U2 R",
  '24': "r U R' U' r' F R F'",
  '25': "F' r U R' U' r' F R",
  '26': "R U2 R' U' R U' R'",
  '27': "R U R' U R U2 R'",
  '28': "r U R' U' r' R U R U' R'",
  '29': "R U R' U' R U' R' F' U' F R U R'",
  '30': "F R' F R2 U' R' U' R U R' F2",
  '31': "R' U' F U R U' R' F' R",
  '32': "L U F' U' L' U L F L'",
  '33': "R U R' U' R' F R F'",
  '34': "R U R2 U' R' F R U R U' F'",
  '35': "R U2 R2 F R F' R U2 R'",
  '36': "L' U' L U' L' U L U L F' L' F",
  '37': "F R' F' R U R U' R'",
  '38': "R U R' U R U' R' U' R' F R F'",
  '39': "L F' L' U' L U F U' L'",
  '40': "R' F R U R' U' F' U R",
  '41': "R U R' U R U2 R' F R U R' U' F'",
  '42': "R' U' R U' R' U2 R F R U R' U' F'",
  '43': "F' U' L' U L F",
  '44': "F U R U' R' F'",
  '45': "F R U R' U' F'",
  '46': "R' U' R' F R F' U R",
  '47': "R' U' R' F R F' R' F R F' U R",
  '48': "F R U R' U' R U R' U' F'",
  '49': "r U' r2 U r2 U r2 U' r",
  '50': "r' U r2 U' r2 U' r2 U r'",
  '51': "F U R U' R' U R U' R' F'",
  '52': "R U R' U R U' B U' B' R'",
  '53': "l' U2 L U L' U' L U L' U l",
  '54': "r U2 R' U' R U R' U' R U' r'",
  '55': "R' F R U R U' R2 F' R2 U' R' U R U R'",
  '56': "r' U' r U' R' U R U' R' U R r' U r",
  '57': "R U R' U' M' U R U' r'",
};

/** Nombres comunes de algunos casos de OLL. */
export const OLL_NAMES: Record<string, string> = {
  '21': 'H', '22': 'Pi', '23': 'Faros', '24': 'Chameleon', '25': 'Bowtie', '26': 'Antisune', '27': 'Sune',
  '33': 'T', '45': 'T', '44': 'P', '43': 'P', '57': 'H de aristas', '28': 'Flecha',
};

export const PLL_ALGS: Record<string, string> = {
  Aa: "x R' U R' D2 R U' R' D2 R2 x'",
  Ab: "x R2 D2 R U R' D2 R U' R x'",
  E: "x' L' U L D' L' U' L D L' U' L D' L' U L D x",
  F: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
  Ga: "R2 U R' U R' U' R U' R2 U' D R' U R D'",
  Gb: "R' U' R U D' R2 U R' U R U' R U' R2 D",
  Gc: "R2 U' R U' R U R' U R2 U D' R U' R' D",
  Gd: "R U R' U' D R2 U' R U' R' U R' U R2 D'",
  H: "M2 U M2 U2 M2 U M2",
  Ja: "R' U L' U2 R U' R' U2 R L U'",
  Jb: "R U R' F' R U R' U' R' F R2 U' R' U'",
  Na: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",
  Nb: "R' U R U' R' F' U' F R U R' F R' F' R U' R",
  Ra: "R U' R' U' R U R D R' U' R D' R' U2 R'",
  Rb: "R2 F R U R U' R' F' R U2 R' U2 R",
  T: "R U R' U' R' F R2 U' R' U' R U R' F'",
  Ua: "M2 U M U2 M' U M2",
  Ub: "M2 U' M U2 M' U' M2",
  V: "R' U R' U' y R' F' R2 U' R' U R' F R F",
  Y: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  Z: "M' U M2 U M2 U M' U2 M2",
};

// ---------- Patrones ----------

const ROT_TO_TOP: Record<string, [number, number]> = {
  // eje, cuartos para que esa cara quede arriba
  U: [0, 0], D: [0, 2], F: [0, -1], B: [0, 1], R: [2, 1], L: [2, -1],
};

/** Gira el cubo para que la cara con centro `color` quede arriba. */
export function withTop(state: string, color: string): string {
  const f = FACE_ORDER.find((x) => state[FACE_ORDER.indexOf(x) * 9 + 4] === color)!;
  const [axis, q] = ROT_TO_TOP[f];
  return q ? rotateWhole(state, axis, q) : state;
}

const SIDES = ['F', 'R', 'B', 'L'];
const sideRow = (s: string, f: string) => s.slice(FACE_ORDER.indexOf(f as any) * 9, FACE_ORDER.indexOf(f as any) * 9 + 3);

/** Patrón de orientación (con la última capa arriba): qué stickers muestran el color de arriba. */
export function ollKey(stateTop: string): string {
  const top = stateTop[4];
  let best = '';
  let s = stateTop;
  for (let a = 0; a < 4; a++) {
    const bits = (s.slice(0, 9) + SIDES.map((f) => sideRow(s, f)).join('')).split('').map((c) => (c === top ? '1' : '0')).join('');
    if (!best || bits < best) best = bits;
    s = applyAlg(s, 'U');
  }
  return best;
}

/** Patrón de permutación (con la última capa arriba y orientada): colores relativos a los centros. */
export function pllKey(stateTop: string): string {
  let best = '';
  let s = stateTop;
  for (let a = 0; a < 4; a++) {
    const centers = SIDES.map((f) => s[FACE_ORDER.indexOf(f as any) * 9 + 4]);
    const rel = SIDES.map((f, fi) => sideRow(s, f).split('').map((c) => (centers.indexOf(c) - fi + 4) % 4).join(''));
    for (let r = 0; r < 4; r++) {
      const str = [...rel.slice(r), ...rel.slice(0, r)].join('');
      if (!best || str < best) best = str;
    }
    s = applyAlg(s, 'U');
  }
  return best;
}

// Tablas: patrón → caso
const UCOLOR = SOLVED[4];
export const OLL_TABLE = new Map<string, string>();
export const PLL_TABLE = new Map<string, string>();
export const OLL_SOLVED_KEY = ollKey(SOLVED);
export const PLL_SOLVED_KEY = pllKey(SOLVED);
for (const [id, alg] of Object.entries(OLL_ALGS)) OLL_TABLE.set(ollKey(withTop(applyAlg(SOLVED, invertAlg(alg)), UCOLOR)), id);
for (const [id, alg] of Object.entries(PLL_ALGS)) PLL_TABLE.set(pllKey(withTop(applyAlg(SOLVED, invertAlg(alg)), UCOLOR)), id);

/** Para dibujar el caso de OLL: 21 valores (9 de arriba y 3 por lado F, R, B, L) en la posición más común. */
export function ollPattern(stateTop: string): boolean[] {
  const top = stateTop[4];
  return (stateTop.slice(0, 9) + SIDES.map((f) => sideRow(stateTop, f)).join('')).split('').map((c) => c === top);
}
