// Ronda oficial: 5 intentos con inspección de 15 s; el resultado es el Ao5 como en la WCA
// (se quitan el mejor y el peor y se promedian los 3 de en medio). Con dos DNF, la ronda es DNF.
import { db } from './db.svelte';
import { eff, type Solve } from './stats';
import { toast } from './toast.svelte';
import { sRecord, sSolved } from './sound';

export interface Round { d: number; times: number[]; avg: number; best: number }  // Infinity = DNF (guardado como -1)
const KEY = 'giro.comps';
const enc = (x: number) => (x === Infinity ? -1 : Math.round(x));
const dec = (x: number) => (x < 0 ? Infinity : x);

export function ao5(times: number[]): number {
  const s = [...times].sort((a, b) => a - b);
  const mid = s.slice(1, 4);
  if (mid.some((t) => t === Infinity)) return Infinity;
  return mid.reduce((a, b) => a + b, 0) / 3;
}

class Comp {
  active = $state(false);
  ids = $state<string[]>([]);
  /** Resultado recién terminado (abre la hoja de resultado). */
  result = $state<Round | null>(null);
  history = $state<Round[]>((() => {
    try { return (JSON.parse(localStorage.getItem(KEY) || '[]') as any[]).map((r) => ({ ...r, times: r.times.map(dec), avg: dec(r.avg), best: dec(r.best) })); }
    catch { return []; }
  })());

  get attempt() { return this.ids.length + 1; }
  get pb(): Round | null {
    const ok = this.history.filter((r) => r.avg !== Infinity);
    return ok.length ? ok.reduce((a, b) => (b.avg < a.avg ? b : a)) : null;
  }

  start() { this.active = true; this.ids = []; this.result = null; toast.say('Ronda oficial: 5 intentos con inspección'); }
  cancel() { this.active = false; this.ids = []; }

  /** Se llama al guardar cada resolución. */
  onSolve(s: Solve | null) {
    if (!this.active || !s) return;
    this.ids = [...this.ids, s.id];
    if (this.ids.length >= 5) this.finish();
  }
  onRemove(id: string) { if (this.active) this.ids = this.ids.filter((x) => x !== id); }

  private finish() {
    const solves = this.ids.map((id) => db.solves.find((s) => s.id === id)).filter(Boolean) as Solve[];
    const times = solves.map(eff);
    const r: Round = { d: Date.now(), times, avg: ao5(times), best: Math.min(...times) };
    const prev = this.pb;
    this.history = [r, ...this.history].slice(0, 100);
    this.save();
    this.active = false; this.ids = [];
    this.result = r;
    if (r.avg !== Infinity && (!prev || r.avg < prev.avg)) sRecord(); else sSolved();
  }

  remove(i: number) { this.history = this.history.filter((_, k) => k !== i); this.save(); }
  private save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.history.map((r) => ({ ...r, times: r.times.map(enc), avg: enc(r.avg), best: enc(r.best) })))); } catch { /* sin espacio */ }
  }
}

export const comp = new Comp();
