// Biblioteca de algoritmos por cubo. En 3x3 y 2x2 los dibujos se calculan con el algoritmo
// (así coinciden siempre); en los demás cubos son dibujos ilustrativos.
import { OLL_ALGS, PLL_ALGS, OLL_NAMES } from './cfop/cases';
import type { PuzzleId } from './puzzles';

export type Diagram =
  | { kind: 'oll'; alg: string }                 // 3x3 visto desde arriba (calculado)
  | { kind: 'pll'; alg: string }                 // 3x3 con flechas (calculado)
  | { kind: 'oll2'; alg: string }                // 2x2 visto desde arriba (calculado)
  | { kind: 'pbl'; alg: string }                 // 2x2 capa de arriba y de abajo con flechas (calculado)
  | { kind: 'grid'; n: number; mark: number[]; swap?: [number, number][]; flip?: boolean } // NxN arriba
  | { kind: 'pyra'; mark: number[]; arrows?: [number, number][] }                         // cara del pyraminx
  | { kind: 'minx'; mark: ('edges' | 'corners' | 'center')[]; cycle?: 'edges' | 'corners' }; // megaminx arriba

export interface AlgCase {
  id: string;            // único en la biblioteca
  name: string;
  alg: string;
  note?: string;
  diagram: Diagram;
}

export interface Section { id: string; name: string; intro?: string; cases: AlgCase[] }

const oll = Object.entries(OLL_ALGS).map(([n, alg]) => ({
  id: `333-oll-${n}`, name: `OLL ${n}` + (OLL_NAMES[n] ? ` (${OLL_NAMES[n]})` : ''), alg, diagram: { kind: 'oll', alg } as Diagram,
}));
const pll = Object.entries(PLL_ALGS).map(([n, alg]) => ({
  id: `333-pll-${n}`, name: `${n}-perm`, alg, diagram: { kind: 'pll', alg } as Diagram,
}));

const LIB: Record<PuzzleId, Section[]> = {
  '333': [
    {
      id: 'beg', name: 'Principiante',
      intro: 'Método por capas. La cruz blanca y su orden se hacen a la intuición; estos son los algoritmos de cada paso.',
      cases: [
        { id: '333-b1', name: 'Esquina de la primera capa', alg: "R U R' U'", note: 'Con la esquina arriba de su lugar, repite hasta que quede bien.', diagram: { kind: 'grid', n: 3, mark: [8] } },
        { id: '333-b2', name: 'Arista de en medio a la derecha', alg: "U R U' R' U' F' U F", diagram: { kind: 'grid', n: 3, mark: [7], swap: [[7, 5]] } },
        { id: '333-b3', name: 'Arista de en medio a la izquierda', alg: "U' L' U L U F U' F'", diagram: { kind: 'grid', n: 3, mark: [7], swap: [[7, 3]] } },
        { id: '333-b4', name: 'Cruz de arriba', alg: "F R U R' U' F'", note: 'Repite desde punto, L o línea hasta tener la cruz.', diagram: { kind: 'oll', alg: "F R U R' U' F'" } },
        { id: '333-b5', name: 'Orientar esquinas (Sune)', alg: "R U R' U R U2 R'", note: 'Repite hasta que toda la cara de arriba sea de un color.', diagram: { kind: 'oll', alg: "R U R' U R U2 R'" } },
        { id: '333-b6', name: 'Acomodar esquinas', alg: "R' F R' B2 R F' R' B2 R2", note: 'Cambia de lugar tres esquinas sin voltearlas. La que ya está bien, ponla adelante a la izquierda.', diagram: { kind: 'pll', alg: "R' F R' B2 R F' R' B2 R2" } },
        { id: '333-b7', name: 'Acomodar aristas', alg: "R U' R U R U R U' R' U' R2", note: 'Con la arista ya buena atrás. Si giran al revés, hazlo dos veces.', diagram: { kind: 'pll', alg: "R U' R U R U R U' R' U' R2" } },
      ],
    },
    { id: 'cross', name: 'Cruz', intro: 'La cruz es el primer paso de CFOP. Una buena cruz se planea completa en la inspección y casi siempre se hace en 8 giros o menos (la mayoría, en 6).', cases: [] },
    { id: 'f2l', name: 'F2L', intro: 'Las dos primeras capas: cada esquina entra junto con su arista. Es la fase más larga de CFOP, y casi todo lo que se gana está en no detenerse entre un par y otro.', cases: [] },
    { id: 'oll', name: 'OLL', intro: 'Los 57 casos para orientar la última capa en un paso.', cases: oll },
    { id: 'pll', name: 'PLL', intro: 'Los 21 casos para acomodar la última capa en un paso.', cases: pll },
  ],
  '222': [
    {
      id: 'beg', name: 'Principiante',
      intro: 'Haz una capa completa a la intuición y después estos pasos.',
      cases: [
        { id: '222-b1', name: 'Orientar esquinas (Sune)', alg: "R U R' U R U2 R'", diagram: { kind: 'oll2', alg: "R U R' U R U2 R'" } },
        { id: '222-b2', name: 'Cambiar dos esquinas', alg: "R U R' U' R' F R2 U' R' U' R U R' F'", note: 'Pon atrás las dos esquinas que se cambian.', diagram: { kind: 'pbl', alg: "R U R' U' R' F R2 U' R' U' R U R' F'" } },
      ],
    },
    {
      id: 'ortega-oll', name: 'Ortega: OLL',
      intro: 'Orienta la capa de arriba. Antes, orienta la de abajo a la intuición.',
      cases: [
        ['Sune', "R U R' U R U2 R'"], ['Antisune', "R U2 R' U' R U' R'"], ['H', "R U2 R' U' R U R' U' R U' R'"],
        ['Pi', "R U2 R2 U' R2 U' R2 U2 R"], ['U', "R2 D' R U2 R' D R U2 R"], ['T', "r U R' U' r' F R F'"], ['L', "F' r U R' U' r' F R"],
      ].map(([n, a]) => ({ id: `222-o-${n}`, name: n, alg: a, diagram: { kind: 'oll2', alg: a } as Diagram })),
    },
    {
      id: 'pbl', name: 'Ortega: PBL',
      intro: 'Acomoda las dos capas a la vez. Las flechas muestran la capa de arriba y la de abajo.',
      cases: [
        ['Adyacente arriba', "R U R' U' R' F R2 U' R' U' R U R' F'"],
        ['Diagonal arriba', "F R U' R' U' R U R' F' R U R' U' R' F R F'"],
        ['Dos diagonales', 'R2 F2 R2'],
        ['Dos adyacentes', "R2 U' B2 U2 R2 U' R2"],
        ['Adyacente arriba, diagonal abajo', "R U' R F2 R' U R'"],
      ].map(([n, a]) => ({ id: `222-p-${n}`, name: n, alg: a, diagram: { kind: 'pbl', alg: a } as Diagram })),
    },
  ],
  '444': [
    {
      id: 'red', name: 'Reducción',
      intro: 'Arma los 6 centros, junta las aristas en pares y resuelve como un 3x3. Las mayúsculas con w giran dos capas.',
      cases: [
        { id: '444-c', name: 'Llevar una pieza de centro', alg: "Rw U Rw'", note: 'Sube la pieza al centro de arriba sin romper lo que ya armaste.', diagram: { kind: 'grid', n: 4, mark: [5, 6, 9, 10] } },
        { id: '444-e', name: 'Emparejar aristas', alg: "Uw' R U R' F R' F' R Uw", note: 'Con las dos mitades a la izquierda y derecha del frente.', diagram: { kind: 'grid', n: 4, mark: [13, 14], swap: [[13, 14]] } },
      ],
    },
    {
      id: 'par', name: 'Paridades',
      intro: 'Casos que no existen en el 3x3. Aparecen al final y se resuelven con estos algoritmos.',
      cases: [
        { id: '444-op', name: 'Paridad de OLL', alg: "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'", note: 'Una arista doble volteada: ponla al frente.', diagram: { kind: 'grid', n: 4, mark: [13, 14], flip: true } },
        { id: '444-pp', name: 'Paridad de PLL', alg: 'r2 U2 r2 Uw2 r2 Uw2', note: 'Cambia la arista de adelante con la de atrás. La r minúscula es solo la capa interna.', diagram: { kind: 'grid', n: 4, mark: [1, 2, 13, 14], swap: [[1, 13]] } },
      ],
    },
  ],
  '555': [
    {
      id: 'red', name: 'Reducción',
      intro: 'Centros de 3x3, aristas de tres piezas y luego como un 3x3.',
      cases: [
        { id: '555-c', name: 'Llevar una pieza de centro', alg: "Rw U Rw'", diagram: { kind: 'grid', n: 5, mark: [6, 7, 8, 11, 12, 13, 16, 17, 18] } },
        { id: '555-e', name: 'Emparejar aristas', alg: "Uw' R U R' F R' F' R Uw", diagram: { kind: 'grid', n: 5, mark: [21, 22, 23] } },
        { id: '555-l2e', name: 'Última arista (paridad)', alg: "Rw2 B2 U2 Lw U2 Rw' U2 Rw U2 F2 Rw F2 Lw' B2 Rw2", note: 'Cuando las dos últimas aristas quedan con las puntas cambiadas.', diagram: { kind: 'grid', n: 5, mark: [21, 23], swap: [[21, 23]] } },
      ],
    },
  ],
  '666': [
    {
      id: 'par', name: 'Paridades',
      intro: 'Igual que en el 4x4, pero con capas internas (3Rw gira tres capas, 3R solo la tercera).',
      cases: [
        { id: '666-op', name: 'Paridad de OLL', alg: "3R2 B2 U2 3L U2 3R' U2 3R U2 F2 3R F2 3L' B2 3R2", diagram: { kind: 'grid', n: 6, mark: [32, 33], flip: true } },
        { id: '666-pp', name: 'Paridad de PLL', alg: '3R2 U2 3R2 3Uw2 3R2 3Uw2', diagram: { kind: 'grid', n: 6, mark: [2, 3, 32, 33], swap: [[2, 32]] } },
      ],
    },
  ],
  pyram: [
    {
      id: 'beg', name: 'Principiante',
      intro: 'Primero gira las puntas (u, l, r, b) a su color; después arma una cara con su capa y termina con estos.',
      cases: [
        { id: 'py-tips', name: 'Alinear puntas', alg: "u l r b", note: 'Cada punta se gira sola hasta que coincide con su centro.', diagram: { kind: 'pyra', mark: [0, 4, 8] } },
        { id: 'py-3c', name: 'Ciclo de tres aristas', alg: "R U R' U R U R'", note: 'Si van al revés, usa el siguiente.', diagram: { kind: 'pyra', mark: [2, 5, 6], arrows: [[2, 5], [5, 6], [6, 2]] } },
        { id: 'py-3cc', name: 'Ciclo de tres aristas al revés', alg: "R' U' R U' R' U' R", diagram: { kind: 'pyra', mark: [2, 5, 6], arrows: [[2, 6], [6, 5], [5, 2]] } },
        { id: 'py-flip', name: 'Voltear dos aristas', alg: "R' L R L' U L' U' L", diagram: { kind: 'pyra', mark: [5, 6] } },
      ],
    },
  ],
  minx: [
    {
      id: 'll', name: 'Última capa',
      intro: 'Con las dos primeras "capas" y el resto armados a la intuición. U2′ en megaminx son dos quintos de vuelta.',
      cases: [
        { id: 'mx-star', name: 'Estrella (orientar aristas)', alg: "F R U R' U' F'", note: 'Repite hasta tener la estrella del color de arriba.', diagram: { kind: 'minx', mark: ['center', 'edges'] } },
        { id: 'mx-oc', name: 'Orientar esquinas (Sune)', alg: "R U R' U R U2' R'", diagram: { kind: 'minx', mark: ['center', 'edges', 'corners'] } },
        { id: 'mx-cc', name: 'Acomodar esquinas', alg: "L' U R U' L U R'", note: 'Cambia de lugar tres esquinas.', diagram: { kind: 'minx', mark: ['corners'], cycle: 'corners' } },
      ],
    },
  ],
};

export function sectionsFor(p: PuzzleId): Section[] { return LIB[p] ?? []; }

// ---------- Estado de cada caso (se guarda en el teléfono) ----------

export type CaseStatus = 'learning' | 'known' | null;
const KEY = 'giro.library';
type Store = Record<string, { s?: CaseStatus; fav?: boolean }>;
export function loadStore(): Store { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } }
export function saveStore(s: Store) { localStorage.setItem(KEY, JSON.stringify(s)); }
