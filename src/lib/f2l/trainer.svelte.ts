// Práctica de F2L: la cruz ya está hecha y una mezcla corta revuelve solo los pares.
// Al terminar, la siguiente mezcla parte del cubo como quedó: nunca hay que armarlo completo.
import { SOLVED, applyMoves, type Face } from '../cube-state';
import { cube, type MoveEntry } from '../cube.svelte';
import { movesBetween } from '../scramble';
import { toCubeFace, shownIn } from '../notation';
import { Guide } from '../guide.svelte';
import { settings } from '../settings.svelte';
import { countTurns } from '../resolve';
import { OPP } from '../cross/solver';
import { crossOk, f2lScramble, solvedPairs, type Plan } from './solver';
import { bestFront, idleOf, reviewPairs, type PairRow, type Step } from './review';
import { sTap, sSolved, sRecord } from '../sound';
import { fmt } from '../stats';
import { toast } from '../toast.svelte';

export type ColorPick = 'bottom' | Face;
export type Phase = 'idle' | 'loading' | 'setup' | 'ready' | 'solving' | 'done';
/** n: pares practicados, m: giros (0 sin cubo), o: solución corta, i: ms parado. */
export interface F2lRec { d: number; t: number; n: number; m: number; o: number; c: Face; i: number }
export interface Result { time: number; turns: number; idle: number; rows: PairRow[]; plan: Plan; start: string; record: boolean }

const KEY = 'giro.f2l';
const PREF = 'giro.f2l.pref';

class F2lTrainer {
  color = $state<ColorPick>('bottom');
  pairs = $state(4);
  phase = $state<Phase>('idle');
  scramble = $state<string[]>([]);
  /** El cubo aún no tenía el F2L hecho: la primera mezcla es completa. */
  full = $state(false);
  guide = new Guide();
  target = $state(SOLVED);
  t0 = $state(0);
  turns = $state(0);
  inCount = $state(0);                 // pares ya metidos, para verlos mientras resuelves
  result = $state<Result | null>(null);
  history = $state<F2lRec[]>([]);
  running = $state(false);
  private plan: Plan = { pairs: [], turns: 0 };
  private log: Step[] = [];
  private tail: string[] = [];         // giros sueltos después de terminar
  private off: (() => void) | null = null;
  private job = 0;

  constructor() {
    try { const h = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(h)) this.history = h; } catch { /* nada */ }
    try { const p = JSON.parse(localStorage.getItem(PREF) || '{}'); if (p.color) this.color = p.color; if (p.pairs >= 1 && p.pairs <= 4) this.pairs = p.pairs; } catch { /* nada */ }
  }
  savePrefs() { try { localStorage.setItem(PREF, JSON.stringify({ color: this.color, pairs: this.pairs })); } catch { /* nada */ } }
  private save() { try { localStorage.setItem(KEY, JSON.stringify($state.snapshot(this.history))); } catch { /* nada */ } }

  get live() { return cube.status === 'connected' || cube.status === 'demo'; }
  /** Cara de la cruz. */
  get face(): Face { return this.color === 'bottom' ? toCubeFace('D') : this.color; }
  private ready(state: string) { return crossOk(state, this.face) && solvedPairs(state, this.face).length === 4; }

  /** Cómo sostener el cubo para una solución: la cruz abajo y el frente que la hace más cómoda. */
  holdFor(moves: string[]): { top: Face; front: Face } {
    const top = OPP[this.face];
    return { top, front: bestFront(moves, this.face, settings.v.front as Face) };
  }
  show(m: string, h: { top: Face; front: Face }) { return shownIn(m, h.top, h.front); }

  start() {
    this.stop();
    this.running = true;
    this.off = cube.on({
      move: (m: string, state: string, e: MoveEntry) => this.onMove(m, state, e.t),
      late: (m: string, e: MoveEntry) => this.onLate(m, e.t),
      facelets: (f: string) => this.onState(f),
    }) as any;
    void this.next();
  }
  stop() { this.job++; this.off?.(); this.off = null; this.running = false; this.phase = 'idle'; }

  /** Otra mezcla. */
  async next() {
    const job = ++this.job;
    this.phase = 'loading'; this.result = null;
    // Un respiro para que se pinte la pantalla: buscar la mezcla ocupa un momento
    await new Promise((r) => setTimeout(r, 20));
    if (job !== this.job) return;
    const s = f2lScramble(this.face, this.pairs, SOLVED);
    this.scramble = s.moves; this.plan = s.plan;
    await this.prepare(job);
  }
  /** Otra vez la misma. */
  async again() { this.result = null; await this.prepare(++this.job); }

  private async prepare(job: number) {
    this.log = []; this.turns = 0; this.inCount = 0; this.tail = [];
    const word = this.scramble.join(' ');
    if (!this.live) { this.full = false; this.target = applyMoves(SOLVED, word); this.phase = 'ready'; return; }
    const from = cube.facelets;
    this.full = !this.ready(from);
    // Con el F2L hecho basta la mezcla corta; si no, se lleva el cubo completo a ese punto
    this.target = applyMoves(this.full ? SOLVED : from, word);
    try {
      const moves = this.full ? (from === this.target ? [] : await movesBetween(from, this.target)) : [...this.scramble];
      if (job !== this.job) return;
      this.guide.set(moves, from);
    } catch { if (job === this.job) { toast.say('No pude preparar la mezcla; inténtalo otra vez'); this.phase = 'idle'; } return; }
    this.phase = 'setup';
    // Si giraste mientras se calculaba, se retoma desde donde va el cubo
    if (cube.facelets !== from) this.onState(cube.facelets); else this.check();
  }
  /** Desde donde esté el cubo hasta la misma mezcla (te saliste de la guía). */
  private async reroute() {
    const job = ++this.job;
    this.phase = 'loading';
    try {
      const from = cube.facelets;
      const moves = await movesBetween(from, this.target);
      if (job !== this.job) return;
      this.guide.set(moves, from);
      this.phase = 'setup';
      if (cube.facelets !== from) this.onState(cube.facelets); else this.check();
    } catch { if (job === this.job) void this.next(); }
  }

  private check() {
    if (this.phase === 'setup' && cube.facelets === this.target) { this.phase = 'ready'; sTap(); }
  }

  private onMove(m: string, state: string, t: number) {
    if (this.phase === 'setup') {
      if (this.guide.step(m)) sTap();
      if (state === this.target) { this.check(); return; }
      if (this.guide.fixes.length > 3) void this.reroute();
    } else if (this.phase === 'ready') {
      this.phase = 'solving'; this.t0 = t; this.log = [];
      this.push(m, state, t);
    } else if (this.phase === 'solving') this.push(m, state, t);
    else if (this.phase === 'done') this.gesture(m);
  }
  private onLate(m: string, t: number) {
    // Ya venía incluido en el estado que mandó el cubo: solo falta contarlo
    if (this.phase !== 'solving') return;
    const at = this.log.length ? this.log.length - 1 : 0;
    const prev = this.log[at - 1]?.state ?? this.target;
    this.log.splice(at, 0, { t: Math.min(t, this.log[at]?.t ?? t), m, state: prev });
    this.count();
  }
  private onState(f: string) {
    if (this.phase === 'setup') {
      if (f === this.target) { this.check(); return; }
      if (!this.guide.sync(f)) void this.reroute();
    } else if (this.phase === 'ready') {
      if (f !== this.target && this.live) { this.phase = 'solving'; this.t0 = performance.now(); this.push(null, f, this.t0); }
    } else if (this.phase === 'solving') this.push(null, f, performance.now());
  }

  private count() { this.turns = countTurns(this.log.map((s) => s.m).filter((m): m is string => !!m)); }
  private push(m: string | null, state: string, t: number) {
    this.log.push({ t, m, state });
    this.count();
    if (!crossOk(state, this.face)) return;
    const n = solvedPairs(state, this.face).length;
    this.inCount = Math.max(0, n - (4 - this.pairs));
    if (n === 4) this.finish(t);
  }

  /** Cuatro cuartos seguidos de la capa de arriba: otra mezcla sin tocar el teléfono (y el cubo queda igual). */
  private gesture(m: string) {
    this.tail = [...this.tail, m].slice(-4);
    if (this.tail.length === 4 && this.tail.every((x) => x === m) && m[0] === OPP[this.face]) { sTap(); void this.next(); }
  }

  /** Sin cubo: tocar para empezar y para terminar. */
  tap() {
    if (this.phase === 'ready') { this.phase = 'solving'; this.t0 = performance.now(); this.log = []; }
    else if (this.phase === 'solving') this.finish(performance.now());
  }

  private finish(t: number) {
    const time = Math.max(0, t - this.t0), live = this.live && this.log.length > 0;
    const best = Math.min(Infinity, ...this.history.filter((h) => h.n === this.pairs).map((h) => h.t));
    const record = time < best && best !== Infinity;
    this.result = {
      time, turns: live ? this.turns : 0, idle: live ? idleOf(this.t0, this.log) : 0,
      rows: live ? reviewPairs(this.face, this.target, this.t0, this.log) : [],
      plan: this.plan, start: this.target, record,
    };
    this.phase = 'done'; this.tail = [];
    this.history = [{ d: Date.now(), t: Math.round(time), n: this.pairs, m: this.result.turns, o: this.plan.turns, c: this.face, i: Math.round(this.result.idle) }, ...this.history].slice(0, 500);
    this.save();
    if (record) { sRecord(); toast.say(`Tu mejor ${this.pairs === 4 ? 'F2L' : this.pairs === 1 ? 'par' : `F2L de ${this.pairs} pares`}: ${fmt(time)}`); }
    else sSolved();
  }

  removeRec(d: number) { this.history = this.history.filter((h) => h.d !== d); this.save(); }
  clearAll() { this.history = []; this.save(); }
  importData(list: any) {
    if (!Array.isArray(list)) return;
    const have = new Set(this.history.map((h) => h.d));
    this.history = [...this.history, ...list.filter((h) => h && typeof h.t === 'number' && typeof h.d === 'number' && h.n >= 1 && !have.has(h.d))].sort((a, b) => b.d - a.d).slice(0, 500);
    this.save();
  }

  /** Resumen de lo que estás practicando (misma cantidad de pares). */
  get summary() {
    const h = this.history.filter((r) => r.n === this.pairs);
    if (!h.length) return null;
    const last = h.slice(0, 12), m = last.filter((r) => r.m > 0);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    return {
      n: h.length, avg: mean(last.map((r) => r.t)), best: Math.min(...h.map((r) => r.t)),
      turns: m.length ? mean(m.map((r) => r.m)) : null, idle: m.length ? mean(m.map((r) => r.i)) : null,
    };
  }
}

export const f2l = new F2lTrainer();
