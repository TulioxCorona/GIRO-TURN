import { whenIdle } from './idle';
import Worker from './scramble.worker.ts?worker&inline';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (s: string) => void>();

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

// Se guardan algunas mezclas listas entre una sesión y otra: así, al abrir la app, hay una al instante
// y el generador (varios segundos de cálculo la primera vez) arranca después, sin competir con la pantalla.
const STOCK = 'giro.mezclas';
const WANT = 3;
let stock: string[] = [];
try { const x = JSON.parse(localStorage.getItem(STOCK) || '[]'); if (Array.isArray(x)) stock = x.filter((s) => typeof s === 'string' && /^([URFDLB][2']? ?){10,30}$/.test(s)); } catch { /* nada */ }
const keep = () => { try { localStorage.setItem(STOCK, JSON.stringify(stock)); } catch { /* nada */ } };
let making: Promise<void> | null = null;
let awake = false, waking = false;

const make = () => (making ??= ask().then((s) => { stock.push(normalize(s)); keep(); making = null; }));
async function fill() { while (stock.length < WANT) await make(); }

/** Devuelve una mezcla nueva y deja otras preparadas. */
export async function nextScramble(): Promise<string> {
  while (!stock.length) { awake = true; await make(); }
  const s = stock.shift()!;
  keep();
  if (awake) void fill(); else warmUp();
  return s;
}

/** Despierta al generador cuando la app ya esté quieta. */
export function warmUp() {
  if (awake || waking) return;
  waking = true;
  whenIdle(() => { awake = true; void fill(); }, 3500);
}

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
