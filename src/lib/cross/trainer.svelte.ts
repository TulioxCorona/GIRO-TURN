// Práctica de cruz: mezcla al azar (con nivel), armado guiado con el cubo GAN, inspección,
// tiempo y giros hasta que la cruz queda, y comparación con la solución óptima.
import { SOLVED, applyMoves, type Face } from '../cube-state';
import { cube } from '../cube.svelte';
import { randomState, movesBetween } from '../scramble';
import { settings } from '../settings.svelte';
import { toCubeFace, shownIn } from '../notation';
import { Guide } from '../guide.svelte';
import { crossDepth, crossSolved, crossSolutions, OPP } from './solver';
import { sTap, sSolved, sRecord } from '../sound';
import { say } from '../speak';
import { fmt } from '../stats';
import { toast } from '../toast.svelte';

export type ColorPick = 'bottom' | 'any' | Face;
export type Level = 'any' | 'easy' | 'mid' | 'hard';
export type Phase = 'idle' | 'loading' | 'setup' | 'inspect' | 'solving' | 'done';
export interface CrossRec { d: number; t: number; m: number; o: number; c: Face; insp: number }
export interface Result { time: number; moves: number; opt: number; color: Face; sols: string[][]; insp: number; start: string; best: Face[] }

const KEY = 'giro.cross';
const PREF = 'giro.cross.pref';
export const LEVELS: Record<Level, [number, number]> = { any: [0, 8], easy: [4, 5], mid: [6, 6], hard: [7, 8] };

class CrossTrainer {
  color = $state<ColorPick>('bottom');
  level = $state<Level>('any');
  showOpt = $state(true);
  phase = $state<Phase>('idle');
  target = $state(SOLVED);
  scramble = $state<string[]>([]);     // giros desde resuelto (para quien no tiene cubo)
  guide = new Guide();
  inspectAt = $state(0);
  t0 = $state(0);
  moves = $state(0);
  result = $state<Result | null>(null);
  history = $state<CrossRec[]>([]);
  running = $state(false);
  computing = $state(false);
  private off: (() => void) | null = null;
  private said = 0;
  /** Para contar como en las competencias: R y R seguidos (lo que el cubo manda para un R2) cuentan como 1. */
  private lastFace = '';

  constructor() {
    try { this.history = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { this.history = []; }
    try { const p = JSON.parse(localStorage.getItem(PREF) || '{}'); if (p.color) this.color = p.color; if (p.level) this.level = p.level; if (p.showOpt != null) this.showOpt = p.showOpt; } catch { /* nada */ }
  }
  savePrefs() { try { localStorage.setItem(PREF, JSON.stringify({ color: this.color, level: this.level, showOpt: this.showOpt })); } catch { /* nada */ } }
  private save() { try { localStorage.setItem(KEY, JSON.stringify($state.snapshot(this.history))); } catch { /* nada */ } }

  get live() { return cube.status === 'connected' || cube.status === 'demo'; }

  /** Color de abajo según cómo sostienes el cubo (internamente). */
  bottomFace(): Face { return toCubeFace('D'); }
  /** Colores que cuentan como cruz con la opción elegida. */
  colors(): Face[] {
    if (this.color === 'any') return ['U', 'R', 'F', 'D', 'L', 'B'];
    return [this.color === 'bottom' ? this.bottomFace() : this.color];
  }
  /** Giros óptimos de la mezcla actual (el mejor color si es neutral). */
  get optimal(): number { return Math.min(...this.colors().map((c) => crossDepth(this.target, c))); }

  /** Cómo sostener el cubo para esa cruz: el color abajo y, de frente, tu color de siempre si se puede. */
  holdFor(c: Face): { top: Face; front: Face } {
    const top = OPP[c];
    const uf = settings.v.front as Face, ut = settings.v.top as Face;
    const front = uf !== c && uf !== top ? uf : ut !== c && ut !== top ? ut : (['U', 'R', 'F', 'D', 'L', 'B'] as Face[]).find((f) => f !== c && f !== top)!;
    return { top, front };
  }
  /** Giro interno → como lo verás sosteniendo el cubo con la cruz de ese color abajo. */
  show(m: string, c: Face) { const h = this.holdFor(c); return shownIn(m, h.top, h.front); }

  start() {
    this.stop();
    this.running = true;
    this.off = cube.on({ move: (m: string) => this.onMove(m), facelets: (f: string) => { if (this.phase === 'setup' && f !== this.target && !this.guide.sync(f)) { void this.prepare(); return; } this.check(); } }) as any;
    void this.next();
  }
  stop() { this.off?.(); this.off = null; this.running = false; this.phase = 'idle'; }

  /** Nueva mezcla con el nivel elegido. */
  async next() {
    this.phase = 'loading'; this.result = null;
    const [lo, hi] = LEVELS[this.level];
    let st = SOLVED;
    for (let i = 0; i < 60; i++) {
      st = await randomState();
      const d = Math.min(...this.colors().map((c) => crossDepth(st, c)));
      if (d >= lo && d <= hi) break;
    }
    this.target = st;
    await this.prepare();
  }

  /** Otra vez la misma mezcla. */
  async again() { this.result = null; await this.prepare(); }

  private async prepare() {
    this.moves = 0; this.inspectAt = 0;
    this.computing = true;
    try {
      this.scramble = await movesBetween(SOLVED, this.target);
      if (this.live) { const from = cube.facelets; this.guide.set(from === this.target ? [] : await movesBetween(from, this.target), from); }
    } catch { toast.say('No pude preparar la mezcla; inténtalo otra vez'); }
    this.computing = false;
    this.phase = this.live ? 'setup' : 'inspect';
    if (!this.live) this.inspectAt = 0;
    this.check();
  }

  private onMove(m: string) {
    if (this.phase === 'setup') {
      if (this.guide.step(m)) sTap();
      if (this.guide.fixes.length > 3) { void this.prepare(); return; }
      this.check();
    } else if (this.phase === 'inspect') {
      this.phase = 'solving'; this.t0 = performance.now(); this.moves = 1; this.lastFace = m[0];
      this.afterMove();
    } else if (this.phase === 'solving') {
      if (m[0] !== this.lastFace) this.moves++;
      this.lastFace = m[0];
      this.afterMove();
    }
  }

  private check() {
    // El cubo confirmó su estado: si la cruz ya estaba (se perdió algún giro), se cierra aquí
    if (this.phase === 'solving' && this.live) { this.afterMove(); return; }
    if (this.phase === 'setup' && cube.facelets === this.target) {
      this.phase = 'inspect'; this.inspectAt = performance.now(); this.said = 0; sTap();
    }
  }

  /** Avisos de voz de inspección (8 y 12 s), si los tienes activados. */
  tick(now: number) {
    if (this.phase !== 'inspect' || !this.inspectAt || !settings.v.voice) return;
    const s = (now - this.inspectAt) / 1000;
    if (s >= 8 && this.said < 8) { this.said = 8; say('8 segundos'); }
    if (s >= 12 && this.said < 12) { this.said = 12; say('12 segundos'); }
  }

  private afterMove() {
    const c = this.colors().find((x) => crossSolved(cube.facelets, x));
    if (c) this.finish(c, cube.facelets);
  }

  /** Sin cubo: tocar para empezar (después de planear) y para terminar. */
  tap() {
    if (this.phase === 'inspect') {
      if (!this.inspectAt) { this.inspectAt = performance.now(); this.said = 0; return; }
      this.phase = 'solving'; this.t0 = performance.now();
    } else if (this.phase === 'solving') {
      const best = this.colors().reduce((a, x) => (crossDepth(this.target, x) < crossDepth(this.target, a) ? x : a));
      this.finish(best, null);
    } else if (this.phase === 'done') void this.next();
  }

  private finish(c: Face, _state: string | null) {
    const time = performance.now() - this.t0;
    const insp = this.inspectAt ? this.t0 - this.inspectAt : 0;
    const opt = crossDepth(this.target, c);
    const bestDepth = this.optimal;
    const best = this.colors().filter((x) => crossDepth(this.target, x) === bestDepth);
    const sols = crossSolutions(this.target, c, 3);
    this.result = { time, moves: this.live ? this.moves : 0, opt, color: c, sols, insp, start: this.target, best };
    this.phase = 'done';
    const prev = this.history.length ? Math.min(...this.history.map((h) => h.t)) : Infinity;
    this.history = [{ d: Date.now(), t: Math.round(time), m: this.result.moves, o: opt, c, insp: Math.round(insp) }, ...this.history].slice(0, 500);
    this.save();
    if (time < prev && this.history.length > 1) { sRecord(); toast.say(`Tu cruz más rápida: ${fmt(time)}`); }
    else sSolved();
  }

  importData(list: any) {
    if (!Array.isArray(list)) return;
    const have = new Set(this.history.map((h) => h.d));
    this.history = [...this.history, ...list.filter((h) => h && typeof h.t === 'number' && typeof h.d === 'number' && !have.has(h.d))].sort((a, b) => b.d - a.d).slice(0, 500);
    this.save();
  }
  removeRec(i: number) { this.history = this.history.filter((_, k) => k !== i); this.save(); }
  clearAll() { this.history = []; this.save(); }

  /** Resumen de las últimas 50. */
  get summary() {
    const h = this.history.slice(0, 50);
    if (!h.length) return null;
    const withMoves = h.filter((r) => r.m > 0);
    return {
      n: h.length,
      avg: h.slice(0, 12).reduce((a, r) => a + r.t, 0) / Math.min(12, h.length),
      best: Math.min(...h.map((r) => r.t)),
      optRate: withMoves.length ? withMoves.filter((r) => r.m <= r.o).length / withMoves.length : null,
      extra: withMoves.length ? withMoves.reduce((a, r) => a + (r.m - r.o), 0) / withMoves.length : null,
    };
  }
}

export const cross = new CrossTrainer();
