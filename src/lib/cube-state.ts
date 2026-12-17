// Estado del cubo en formato Kociemba (54 letras, caras U R F D L B).
// Los giros se aplican rotando las posiciones 3D de cada sticker, así el
// mismo modelo sirve para el estado y para el dibujo 3D.

export const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type Face = (typeof FACES)[number];

export type V3 = [number, number, number];

/** Normal hacia afuera de cada cara (x derecha, y arriba, z al frente). */
export const NORMAL: Record<Face, V3> = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
};

/** Posición del cubito (enteros -1..1) y normal de cada uno de los 54 stickers. */
export function stickerGeometry(i: number): { pos: V3; normal: V3 } {
  const face = FACES[Math.floor(i / 9)];
  const k = i % 9, r = Math.floor(k / 3), c = k % 3;
  let pos: V3;
  switch (face) {
    case 'U': pos = [c - 1, 1, r - 1]; break;
    case 'R': pos = [1, 1 - r, 1 - c]; break;
    case 'F': pos = [c - 1, 1 - r, 1]; break;
    case 'D': pos = [c - 1, -1, 1 - r]; break;
    case 'L': pos = [-1, 1 - r, c - 1]; break;
    case 'B': pos = [1 - c, 1 - r, -1]; break;
  }
  return { pos, normal: NORMAL[face] };
}

const GEOM = Array.from({ length: 54 }, (_, i) => stickerGeometry(i));
const key = (p: V3, n: V3) => `${p.join(',')}|${n.join(',')}`;
const INDEX = new Map(GEOM.map((g, i) => [key(g.pos, g.normal), i]));

/** Rota un vector entero alrededor de un eje cartesiano en múltiplos de 90°. */
function rot(v: V3, axis: V3, quarter: number): V3 {
  let [x, y, z] = v;
  const q = ((quarter % 4) + 4) % 4;
  for (let t = 0; t < q; t++) {
    // +90° (regla de la mano derecha) alrededor del eje
    if (axis[0]) { const s = axis[0]; [y, z] = [-z * s, y * s]; }
    else if (axis[1]) { const s = axis[1]; [x, z] = [z * s, -x * s]; }
    else { const s = axis[2]; [x, y] = [-y * s, x * s]; }
  }
  return [x, y, z];
}

export interface ParsedMove { face: Face; quarters: number; text: string }

/** Convierte "R", "R'", "R2" en cara y cuartos de vuelta en sentido horario. */
export function parseMove(m: string): ParsedMove | null {
  const t = m.trim();
  const face = t[0] as Face;
  if (!FACES.includes(face)) return null;
  const quarters = t.includes('2') ? 2 : t.includes("'") ? -1 : 1;
  return { face, quarters, text: t };
}

/** Índices de los stickers que se mueven con un giro de esa cara. */
export function layerStickers(face: Face): number[] {
  const n = NORMAL[face];
  const out: number[] = [];
  GEOM.forEach((g, i) => {
    if (g.pos[0] * n[0] + g.pos[1] * n[1] + g.pos[2] * n[2] === 1) out.push(i);
  });
  return out;
}

export function applyMove(state: string, move: ParsedMove): string {
  const n = NORMAL[move.face];
  // Horario visto desde la cara = -90° alrededor de su normal hacia afuera.
  const q = -move.quarters;
  const next = state.split('');
  for (const i of layerStickers(move.face)) {
    const g = GEOM[i];
    const j = INDEX.get(key(rot(g.pos, n, q), rot(g.normal, n, q)))!;
    next[j] = state[i];
  }
  return next.join('');
}

export function applyMoves(state: string, moves: string): string {
  for (const m of moves.split(/\s+/).filter(Boolean)) {
    const p = parseMove(m);
    if (p) state = applyMove(state, p);
  }
  return state;
}

export function isSolved(state: string): boolean {
  for (let f = 0; f < 6; f++) {
    const c = state[f * 9 + 4];
    for (let k = 0; k < 9; k++) if (state[f * 9 + k] !== c) return false;
  }
  return true;
}

export function invertMove(m: string): string {
  if (m.endsWith('2')) return m;
  return m.endsWith("'") ? m.slice(0, -1) : m + "'";
}
