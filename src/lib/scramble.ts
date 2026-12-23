import Worker from './scramble.worker.ts?worker&inline';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (s: string) => void>();
let buffer: Promise<string> | null = null;

function ask(solve?: string, to?: string, random?: boolean): Promise<string> {
  if (!worker) {
    worker = new Worker();
    worker.onmessage = (e) => {
      const f = pending.get(e.data.id);
      pending.delete(e.data.id);
      f?.(e.data.scramble);
    };
  }
  const id = ++seq;
  return new Promise((res) => { pending.set(id, res); worker!.postMessage({ id, solve, to, random }); });
}

/** Devuelve una mezcla nueva y deja la siguiente preparada. */
export async function nextScramble(): Promise<string> {
  const current = buffer ?? ask();
  buffer = ask();
  return normalize(await current);
}

/** Calienta el generador (la primera vez tarda unos segundos en el teléfono). */
export function warmUp() { if (!buffer) buffer = ask(); }

function normalize(s: string) { return s.trim().split(/\s+/).join(' '); }

/** Giros (solo caras) que resuelven un estado de 54 calcomanías (orden URFDLB). */
export async function solveState(facelets: string): Promise<string[]> {
  const r = await ask(facelets);
  if (r === 'ERROR') throw new Error('estado imposible');
  return normalize(r).split(' ').filter(Boolean);
}

/** Giros (solo caras) que llevan el cubo del estado `from` al estado `to`. */
export async function movesBetween(from: string, to: string): Promise<string[]> {
  const r = await ask(from, to);
  if (r === 'ERROR') throw new Error('estado imposible');
  return normalize(r).split(' ').filter(Boolean);
}

/** Un estado del cubo al azar (54 calcomanías). */
export function randomState(): Promise<string> { return ask(undefined, undefined, true); }
