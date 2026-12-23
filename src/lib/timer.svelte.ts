// Cronómetro: mezcla guiada, inspección, inicio con el primer giro y fin al resolver.
import { comp } from './comp.svelte';
import { cubeTimestampLinearFit } from 'gan-web-bluetooth';
import { cube, type MoveEntry } from './cube.svelte';
import { db } from './db.svelte';
import { settings } from './settings.svelte';
import { nextScramble, warmUp } from './scramble';
import { scrambleFor } from './puzzles';
import { applyMoves, applyMove, parseMove, isSolved, invertMove, SOLVED } from './cube-state';
import * as THREE from 'three';
import { say, beep } from './speak';
import { sSolved, sRecord, sTap } from './sound';
import { eff, fmt, averageOf, bestAverage } from './stats';
import { toast } from './toast.svelte';
import { chooseTimes } from './timing';
import type { Solve, Penalty } from './stats';
import { FourTurns } from './four';

export type Phase =
  | 'loading'      // generando la mezcla
  | 'scrambling'   // hay que hacer la mezcla
  | 'inspecting'   // 15 s de inspección
  | 'ready'        // esperando el primer giro (sin inspección)
  | 'holding'      // modo manual: dedo presionado, aún no listo
  | 'armed'        // modo manual: listo, al soltar arranca
  | 'solving';

export interface Guide {
  tokens: string[];
  idx: number;
  half: string | null;   // en un X2, el primer cuarto ya hecho
  fixes: string[];       // giros para deshacer errores (el último va primero)
}

class Timer {
  phase = $state<Phase>('loading');
  scramble = $state('');
  guide = $state<Guide>({ tokens: [], idx: 0, half: null, fixes: [] });
  startAt = $state(0);           // performance.now() del inicio
  inspectAt = $state(0);
  /** Sin cubo: tiempos marcados de las fases en curso. */
  splits = $state<number[]>([]);
  last = $state.raw<Solve | null>(null);
  warnUnsolved = $state(false);

  private target = '';
  private solveMoves: MoveEntry[] = [];
  /** Estado del cubo antes del primer giro y muestras del giroscopio de la resolución en curso. */
  private startState: string | undefined;
  private gyroSamples: number[] = [];
  private gyroLast = new THREE.Quaternion();
  private gyroHave = false;
  private gyroStartInv = new THREE.Quaternion();
  private gyroLastAt = -1e9;
  /** Giros de la resolución en curso, para mostrarlos en vivo. */
  liveMoves = $state<MoveEntry[]>([]);
  private inspectionPenalty: Penalty = 'ok';
  private said8 = false;
  private said12 = false;
  private inspectTimer: ReturnType<typeof setInterval> | null = null;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;

  /** Con el cubo inteligente solo en sesiones de 3x3. */
  smart = $derived((cube.status === 'connected' || cube.status === 'demo') && db.puzzle === '333');

  init() {
    warmUp();
    cube.on({
      move: (m, next, e) => this.onMove(m, next, e),
      late: (_m, e) => this.onLate(e),
      gyro: (q) => this.onGyro(q),
      facelets: () => {
        const g = this.guide;
        // Si el cubo corrigió su estado antes de empezar la mezcla, la mezcla parte de ahí.
        if (this.phase === 'scrambling' && !g.idx && !g.half && !g.fixes.length) {
          this.target = applyMoves(cube.facelets, this.scramble);
          this.warnUnsolved = cube.facelets !== SOLVED;
        }
        this.checkTarget();
        // El cubo confirmó que está resuelto aunque se haya perdido algún giro por Bluetooth.
        if (this.phase === 'solving' && isSolved(cube.facelets)) this.finishSoon();
      },
    });
    this.newScramble();
  }

  async newScramble() {
    this.phase = 'loading';
    const s = db.puzzle === '333' ? await nextScramble() : scrambleFor(db.puzzle);
    this.scramble = s;
    this.guide = { tokens: s.split(/\s+/), idx: 0, half: null, fixes: [] };
    this.target = db.puzzle === '333' ? applyMoves(cube.facelets, s) : '';
    this.warnUnsolved = this.smart && cube.facelets !== SOLVED;
    this.phase = 'scrambling';
    if (this.skipResult) { this.skipResult = false; this.dismiss(); }
  }

  /** El cubo ya está mezclado de otra forma: pasar directo a resolver. */
  skipScramble() {
    this.guide = { ...this.guide, idx: this.guide.tokens.length, half: null, fixes: [] };
    this.scrambled();
  }

  /** Se marcó el cubo como resuelto: la mezcla se recalcula desde ahí. */
  resync() {
    if (this.phase === 'scrambling' && this.guide.idx === 0 && !this.guide.fixes.length) {
      this.target = applyMoves(cube.facelets, this.scramble);
      this.warnUnsolved = false;
    }
  }

  /** El giro que la flecha del cubo 3D debe señalar ahora. */
  hintMove = $derived.by(() => {
    const g = this.guide;
    if (g.fixes.length) return g.fixes[g.fixes.length - 1];
    if (g.idx >= g.tokens.length) return null;
    return g.half ?? g.tokens[g.idx];
  });

  get scrambleProgress() { return this.guide.idx + (this.guide.half ? 0.5 : 0); }

  // ---------- Mezcla guiada ----------

  private guideMove(m: string, next: string) {
    const g = this.guide;
    let fixes = [...g.fixes];
    let { idx, half } = g;
    const started = idx > 0 || half || fixes.length;

    if (!started) {
      const t = g.tokens[0];
      if (t && (m === t || (t.endsWith('2') && m[0] === t[0]))) {
        // Empezó la mezcla
        if (t.endsWith('2')) half = m; else idx = 1;
      } else {
        // Solo está jugando con el cubo: se ignora y la mezcla parte del estado actual.
        this.target = applyMoves(next, this.scramble);
        this.warnUnsolved = next !== SOLVED;
        return;
      }
    } else if (!fixes.length && idx + (half ? 0.5 : 0) < 2 && !this.matches(m, idx, half)) {
      // Con menos de 2 giros correctos, un giro distinto se toma como juego, no como error.
      this.target = applyMoves(next, this.scramble);
      this.warnUnsolved = next !== SOLVED;
      this.guide = { tokens: g.tokens, idx: 0, half: null, fixes: [] };
      return;
    } else if (fixes.length) {
      fixes = addFix(fixes, invertMove(m));
    } else if (idx < g.tokens.length) {
      const t = g.tokens[idx];
      if (t.endsWith('2') && m[0] === t[0]) {
        if (!half) half = m;
        else if (m === half) { idx++; half = null; }
        else half = null; // deshizo el primer cuarto
      } else if (m === t) idx++;
      else fixes = addFix(fixes, invertMove(m));
    } else {
      fixes = addFix(fixes, invertMove(m));
    }

    if (fixes.length > 3) {
      // Se salió mucho de la mezcla: se reinicia la guía desde el estado actual.
      idx = 0; half = null; fixes = [];
      this.target = applyMoves(next, this.scramble);
    }
    this.guide = { tokens: g.tokens, idx, half, fixes };
  }

  /** ¿El giro m es el que sigue en la mezcla? */
  private matches(m: string, idx: number, half: string | null) {
    const t = this.guide.tokens[idx];
    if (!t) return false;
    if (t.endsWith('2')) return half ? m === half : m[0] === t[0];
    return m === t;
  }

  private checkTarget() {
    if (this.phase !== 'scrambling' || !this.smart) return;
    const g = this.guide;
    const guideDone = g.idx >= g.tokens.length && !g.fixes.length && !g.half;
    // Lista cuando el cubo llega al estado de la mezcla, o cuando la guía termina.
    if (cube.facelets === this.target || guideDone) this.scrambled();
  }

  private scrambled() {
    if (settings.v.inspection || comp.active) this.startInspection();
    else this.phase = 'ready';
  }

  // ---------- Inspección ----------

  startInspection() {
    this.phase = 'inspecting';
    this.inspectAt = performance.now();
    this.inspectionPenalty = 'ok';
    this.said8 = this.said12 = false;
    this.stopInspectTimer();
    this.inspectTimer = setInterval(() => {
      const s = (performance.now() - this.inspectAt) / 1000;
      if (settings.v.voice && s >= 8 && !this.said8) { this.said8 = true; say('ocho segundos', 1); }
      if (settings.v.voice && s >= 12 && !this.said12) { this.said12 = true; say('doce', 2); }
      if (s >= 15) this.inspectionPenalty = '+2';
      if (s >= 17) {
        this.inspectionPenalty = 'dnf';
        this.stopInspectTimer();
        beep(3, 440);
        this.finish(0, [], 'dnf');
      }
    }, 100);
  }

  private stopInspectTimer() {
    if (this.inspectTimer) clearInterval(this.inspectTimer);
    this.inspectTimer = null;
  }

  // ---------- Con el cubo inteligente ----------

  /** La pantalla del cronómetro está a la vista (el gesto de siguiente solo cuenta ahí). */
  visible = false;
  private four = new FourTurns();
  private skipResult = false;
  /** Quita el resultado y deja la siguiente mezcla lista para empezar desde como está el cubo. */
  dismiss() {
    this.last = null;
    if (this.phase !== 'scrambling') return;
    this.guide = { tokens: this.guide.tokens, idx: 0, half: null, fixes: [] };
    if (this.smart) { this.target = applyMoves(cube.facelets, this.scramble); this.warnUnsolved = cube.facelets !== SOLVED; }
  }

  private onMove(m: string, next: string, e: MoveEntry) {
    if (!this.smart) return;
    // Con el resultado en pantalla: cuatro giros seguidos de la misma capa pasan a la siguiente mezcla
    if (settings.v.fourNext && this.visible && (this.phase === 'loading' || (this.phase === 'scrambling' && this.last)) && this.four.push(m, e.t)) {
      sTap();
      if (this.phase === 'loading') this.skipResult = true;   // aún se está guardando
      else { this.dismiss(); return; }
    }
    switch (this.phase) {
      case 'scrambling':
        this.guideMove(m, next);
        this.checkTarget();
        break;
      case 'inspecting':
      case 'ready':
        this.stopInspectTimer();
        this.phase = 'solving';
        this.startAt = e.t;
        this.solveMoves = [e];
        this.liveMoves = [e];
        // Estado real antes de este primer giro, y el giroscopio desde aquí.
        this.startState = applyMove(next, parseMove(invertMove(m))!);
        this.gyroSamples = [];
        this.gyroLastAt = -1e9;
        if (this.gyroHave) {
          this.gyroStartInv.copy(this.gyroLast).invert();
          this.gyroSamples.push(0, 0, 0, 0, 1);
          this.gyroLastAt = 0;
        }
        if (isSolved(next)) this.finishSmart();
        break;
      case 'solving':
        // Ya estaba resuelto y solo se esperaban giros atrasados: este es de después
        if (this.waitLate) { this.finishSmart(); break; }
        this.solveMoves.push(e);
        this.liveMoves = [...this.liveMoves, e];
        if (isSolved(next)) this.finishSmart();
        break;
    }
  }

  /** Giro recuperado: la vista ya lo tenía, aquí se agrega a la resolución en su lugar. */
  private onLate(e: MoveEntry) {
    if (!this.smart || this.phase !== 'solving' || !this.solveMoves.length) return;
    this.solveMoves.push(e);
    this.liveMoves = [...this.liveMoves, e];
    if (this.waitLate && this.logSolved()) this.finishSmart();
  }
  /** ¿La lista de giros, desde el estado inicial, llega a resuelto? */
  private logSolved() {
    return !!this.startState && isSolved(applyMoves(this.startState, this.solveMoves.map((x) => x.move).join(' ')));
  }
  private waitLate: ReturnType<typeof setTimeout> | null = null;
  /** El cubo dice que ya está resuelto. Si a la lista le faltan giros, se les da un momento para llegar. */
  private finishSoon() {
    if (this.waitLate) return;
    if (this.logSolved()) { this.finishSmart(); return; }
    this.waitLate = setTimeout(() => { this.waitLate = null; this.finishSmart(); }, 450);
  }

  /** Detener a mano (tocando el tiempo): cuenta hasta tu último giro. */
  stopNow() {
    if (this.phase !== 'solving') return;
    if (this.smart && this.solveMoves.length) this.finishSmart();
    else this.finish(performance.now() - this.startAt, [], this.inspectionPenalty);
  }

  /** Guarda la orientación del cubo (unas 20 veces por segundo) mientras resuelves. */
  private onGyro(q: { x: number; y: number; z: number; w: number }) {
    // Ejes de GAN (+X rojo, +Y azul, +Z blanco) a ejes de la escena
    this.gyroLast.set(q.x, q.z, -q.y, q.w).normalize();
    if (!this.gyroHave) { this.gyroHave = true; return; }
    if (this.phase !== 'solving') return;
    if (!this.gyroSamples.length) {
      this.gyroStartInv.copy(this.gyroLast).invert();
    }
    const t = performance.now() - this.startAt;
    if (t - this.gyroLastAt < 45) return;
    this.gyroLastAt = t;
    const r = this.gyroStartInv.clone().multiply(this.gyroLast);
    const k = (v: number) => Math.round(v * 10000) / 10000;
    this.gyroSamples.push(Math.round(Math.max(0, t)), k(r.x), k(r.y), k(r.z), k(r.w));
  }

  private finishSmart() {
    if (this.phase !== 'solving') return;
    if (this.waitLate) { clearTimeout(this.waitLate); this.waitLate = null; }
    this.phase = 'loading';
    this.four.reset(); this.skipResult = false;
    const fitted = cubeTimestampLinearFit(
      this.solveMoves.map((x) => ({ face: 0, direction: 0, move: x.move, cubeTimestamp: x.cubeTs, localTimestamp: x.localTs })) as any,
    );
    // Llegada al teléfono, contada desde el primer giro
    const local = this.solveMoves.map((x) => x.t - this.solveMoves[0].t);
    const times = chooseTimes(fitted.map((f) => f.cubeTimestamp), local);
    const total = times.length ? times[times.length - 1] : performance.now() - this.startAt;
    const moves: [string, number][] = fitted.map((f, i) => [f.move, Math.round(times[i])]);
    this.finish(Math.max(0, total), moves, this.inspectionPenalty);
  }

  private async finish(ms: number, moves: [string, number][], penalty: Penalty) {
    this.stopInspectTimer();
    const used = this.inspectAt ? performance.now() - this.inspectAt : undefined;
    const prevBest = db.times.length ? Math.min(...db.times) : Infinity;
    const prevAvg = [5, 12, 100].map((n) => bestAverage(db.times, n));
    this.last = await db.add({
      date: Date.now(),
      time: Math.round(ms),
      penalty,
      scramble: this.scramble,
      moves: moves.length ? moves : undefined,
      smart: this.smart,
      inspection: settings.v.inspection || comp.active ? Math.round(Math.min(used ?? 0, 17000)) : undefined,
      start: moves.length ? this.startState : undefined,
      gyro: moves.length && this.gyroSamples.length >= 10 ? this.gyroSamples : undefined,
      splits: !moves.length && this.splits.length === 3 ? this.splits : undefined,
    });
    comp.onSolve(this.last);
    this.splits = [];
    this.startState = undefined;
    this.gyroSamples = [];
    this.inspectAt = 0;
    const t = eff(this.last);
    // ¿Récord? Primero el promedio más largo que mejoró, si no el mejor tiempo.
    let record = '';
    [5, 12, 100].forEach((n, i) => {
      const now = averageOf(db.times, n);
      const before = prevAvg[i];
      if (now != null && now !== Infinity && (before == null || now < before) && db.times.length > n) record = `Nuevo récord de Ao${n}: ${fmt(now)}`;
    });
    if (t !== Infinity && t < prevBest && db.times.length > 1) record = record || `Nuevo mejor tiempo: ${fmt(t)}`;
    if (record) { sRecord(); toast.say(record); }
    else if (t !== Infinity) sSolved();
    await this.newScramble();
  }

  // ---------- Sin cubo: tocar la pantalla ----------

  press() {
    if (this.smart) return;
    if (this.phase === 'solving') {
      const t = performance.now() - this.startAt;
      if (settings.v.splits && db.puzzle === '333' && this.splits.length < 3) { this.splits = [...this.splits, Math.round(t)]; sTap(); return; }
      this.finish(t, [], this.inspectionPenalty);
      return;
    }
    // La inspección empieza al soltar, para que deslizar de lado no la dispare
    if (this.phase === 'scrambling' && (settings.v.inspection || comp.active)) { this.tapped = true; return; }
    if (this.phase === 'scrambling' || this.phase === 'inspecting' || this.phase === 'ready') {
      const from = this.phase;
      this.phase = 'holding';
      this.holdTimer = setTimeout(() => { if (this.phase === 'holding') this.phase = 'armed'; }, settings.v.holdMs);
      if (settings.v.holdMs === 0) this.phase = 'armed';
      this.backTo = from;
    }
  }
  private backTo: Phase = 'scrambling';

  private tapped = false;
  /** Hay un intento en curso: no se cambia de pantalla por accidente. */
  get busy() { return this.phase === 'inspecting' || this.phase === 'ready' || this.phase === 'solving' || this.phase === 'armed' && settings.v.holdMs > 0; }
  /** El toque resultó ser un deslizamiento: no arranca nada. */
  abortPress() {
    this.tapped = false;
    if (this.holdTimer) clearTimeout(this.holdTimer);
    if (this.phase === 'holding' || this.phase === 'armed') this.phase = this.backTo;
  }

  release() {
    if (this.smart) return;
    if (this.tapped) { this.tapped = false; if (this.phase === 'scrambling') this.startInspection(); return; }
    if (this.holdTimer) clearTimeout(this.holdTimer);
    if (this.phase === 'armed') {
      this.stopInspectTimer();
      this.phase = 'solving';
      this.splits = [];
      this.startAt = performance.now();
    } else if (this.phase === 'holding') {
      this.phase = this.backTo;
    }
  }

  /** Tiempo escrito a mano (de otro cronómetro). */
  async addTyped(ms: number, penalty: Penalty) {
    this.stopInspectTimer();
    this.inspectAt = 0;
    const prevBest = db.times.length ? Math.min(...db.times) : Infinity;
    this.last = await db.add({ date: Date.now(), time: Math.round(ms), penalty, scramble: this.scramble, smart: false, typed: true });
    comp.onSolve(this.last);
    const t = eff(this.last);
    if (t !== Infinity && t < prevBest && db.times.length > 1) { sRecord(); toast.say(`Nuevo mejor tiempo: ${fmt(t)}`); }
    else sSolved();
    await this.newScramble();
  }

  // ---------- Última resolución ----------

  async penalize(p: Penalty) {
    if (!this.last) return;
    const next: Penalty = this.last.penalty === p ? 'ok' : p;
    await db.setPenalty(this.last.id, next);
    this.last = { ...this.last, penalty: next };
  }

  async removeLast() {
    if (!this.last) return;
    await db.remove(this.last.id);
    comp.onRemove(this.last.id);
    this.last = null;
  }

  /** Cancela la resolución en curso sin guardarla. */
  cancel() {
    if (this.waitLate) { clearTimeout(this.waitLate); this.waitLate = null; }
    this.stopInspectTimer();
    this.inspectAt = 0;
    this.newScramble();
  }
}

export const timer = new Timer();

/** Cuartos de vuelta: X = 1, X2 = 2, X' = 3. */
const quarters = (m: string) => (m.endsWith('2') ? 2 : m.endsWith("'") ? 3 : 1);

/** Agrega un giro pendiente juntándolo con el anterior si es de la misma cara. */
function addFix(fixes: string[], m: string): string[] {
  const out = [...fixes];
  const top = out[out.length - 1];
  if (top && top[0] === m[0]) {
    out.pop();
    const q = (quarters(top) + quarters(m)) % 4;
    if (q) out.push(m[0] + (q === 2 ? '2' : q === 3 ? "'" : ''));
  } else out.push(m);
  return out;
}
