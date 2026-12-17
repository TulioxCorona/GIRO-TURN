// Cubos que maneja el cronómetro. Solo el 3x3 se conecta (cubo inteligente);
// los demás usan el cronómetro tocando la pantalla y mezclas de giros al azar.

export type PuzzleId = '333' | '222' | '444' | '555' | '666' | 'pyram' | 'minx';

export interface Puzzle { id: PuzzleId; name: string; short: string }

export const PUZZLES: Puzzle[] = [
  { id: '333', name: '3x3', short: '3x3' },
  { id: '222', name: '2x2', short: '2x2' },
  { id: '444', name: '4x4', short: '4x4' },
  { id: '555', name: '5x5', short: '5x5' },
  { id: '666', name: '6x6', short: '6x6' },
  { id: 'pyram', name: 'Pyraminx', short: 'Pyra' },
  { id: 'minx', name: 'Megaminx', short: 'Mega' },
];

export const puzzleName = (id?: string) => PUZZLES.find((p) => p.id === (id ?? '333'))?.name ?? '3x3';

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const SUF = ['', "'", '2'];
const AXIS: Record<string, number> = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };

/** Giros al azar sin repetir cara ni hacer tres seguidos del mismo eje. */
function randomMoves(faces: string[], count: number, extra: (face: string) => string = (f) => f): string {
  const out: string[] = [];
  let last = '', prevAxisRun: string[] = [];
  while (out.length < count) {
    const base = pick(faces);
    const face = base.replace(/^\d|w$/g, '')[0];
    if (base === last) continue;
    const ax = AXIS[face];
    if (prevAxisRun.length >= 2 && prevAxisRun.every((f) => AXIS[f] === ax)) continue;
    out.push(extra(base) + pick(SUF));
    last = base;
    prevAxisRun = [...prevAxisRun.slice(-1), face];
  }
  return out.join(' ');
}

/** Mezcla para cubos que no son 3x3 (el 3x3 usa estado aleatorio, como la WCA). */
export function scrambleFor(id: PuzzleId): string {
  switch (id) {
    case '222': return randomMoves(['R', 'U', 'F'], 11);
    case '444': return randomMoves(['U', 'D', 'R', 'L', 'F', 'B', 'Uw', 'Rw', 'Fw'], 40);
    case '555': return randomMoves(['U', 'D', 'R', 'L', 'F', 'B', 'Uw', 'Dw', 'Rw', 'Lw', 'Fw', 'Bw'], 60);
    case '666': return randomMoves(['U', 'D', 'R', 'L', 'F', 'B', 'Uw', 'Dw', 'Rw', 'Lw', 'Fw', 'Bw', '3Uw', '3Rw', '3Fw'], 80);
    case 'pyram': {
      const moves: string[] = [];
      let last = '';
      while (moves.length < 10) {
        const f = pick(['U', 'L', 'R', 'B']);
        if (f === last) continue;
        moves.push(f + pick(['', "'"]));
        last = f;
      }
      for (const t of ['u', 'l', 'r', 'b']) { const r = Math.random(); if (r < 2 / 3) moves.push(t + (r < 1 / 3 ? '' : "'")); }
      return moves.join(' ');
    }
    case 'minx': {
      // Formato de la WCA (Pochmann): 7 líneas de R++/D-- terminadas en U o U'
      const lines: string[] = [];
      for (let l = 0; l < 7; l++) {
        const parts: string[] = [];
        for (let i = 0; i < 5; i++) parts.push('R' + pick(['++', '--']), 'D' + pick(['++', '--']));
        parts.push(pick(['U', "U'"]));
        lines.push(parts.join(' '));
      }
      return lines.join('\n');
    }
    default: return '';
  }
}
