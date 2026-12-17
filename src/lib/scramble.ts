import Worker from './scramble.worker.ts?worker&inline';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (s: string) => void>();
let buffer: Promise<string> | null = null;

function ask(): Promise<string> {
  if (!worker) {
    worker = new Worker();
    worker.onmessage = (e) => {
      const f = pending.get(e.data.id);
      pending.delete(e.data.id);
      f?.(e.data.scramble);
    };
  }
  const id = ++seq;
  return new Promise((res) => { pending.set(id, res); worker!.postMessage({ id }); });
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
