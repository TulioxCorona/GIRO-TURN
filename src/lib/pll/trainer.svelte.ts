// Entrenador de PLL con el cubo GAN.
// Uno por uno: te guía para armar el caso en tu cubo, haces el algoritmo y se mide.
// Seguidos: desde resuelto, haces el algoritmo varias veces hasta volver a resuelto, y pasas al siguiente.
import { SOLVED, applyMove, applyMoves, parseMove, invertMove } from '../cube-state';
import { applyAlg } from '../cfop/engine';
import { cube } from '../cube.svelte';
import { movesBetween } from '../scramble';
import { toCubeFace } from '../notation';
import { settings } from '../settings.svelte';
import { PLL_OPTIONS } from './options';
import { canon, caseFor, aufTo, orderOf } from './core';
import { sTap, sSolved, sRecord } from '../sound';
import { fmt } from '../stats';
import { toast } from '../toast.svelte';
import { loadStore, saveStore } from '../library';

import { OLL_OPTIONS } from './oll-options';
import { OLL_NAMES } from '../cfop/cases';
import { shown } from '../notation';
import { isPurePll } from './core';
import { readAlg, sameAlg, solves } from './custom';

/** Qué se entrena: PLL u OLL. */
export interface TrainerCfg {
  kind: 'pll' | 'oll';
  title: string;                         // "Entrenador de PLL"
  options: Record<string, string[]>;
  storeKey: string; pickKey: string; lib: string;
  label: (id: string) => string;         // "T-perm", "OLL 27"
  sub: (id: string) => string;           // nombre extra ("Sune")
  first: string;
}
export const PLL_CFG: TrainerCfg = {
  kind: 'pll', title: 'Entrenador de PLL', options: PLL_OPTIONS, storeKey: 'giro.pll', pickKey: 'giro.pll.picked', lib: '333-pll-',
  label: (id) => `${id}-perm`, sub: () => '', first: 'T',
};
export const OLL_CFG: TrainerCfg = {
  kind: 'oll', title: 'Entrenador de OLL', options: OLL_OPTIONS, storeKey: 'giro.oll', pickKey: 'giro.oll.picked', lib: '333-oll-',
  label: (id) => `OLL ${id}`, sub: (id) => OLL_NAMES[id] ?? '', first: '27',
};

export const PLL_IDS = Object.keys(PLL_OPTIONS);
export type Mode = 'single' | 'chain';
export type Phase = 'idle' | 'setup' | 'ready' | 'solving' | 'done';

/** Un tiempo del entrenador: ms, fecha y cuál de los algoritmos usaste. */
export interface Rec { t: number; d: number; a: number }
/**
 * Un algoritmo tuyo. `k` lo identifica para siempre (los de la app usan su posición, 0-99; los tuyos, de 100
 * en adelante), así tus tiempos siguen ligados al correcto aunque borres otro. `x`: borrado, pero con tiempos.
 */
export interface Mine { k: number; alg: string; x?: true }
export interface Option { k: number; alg: string; mine: boolean }
interface Store { fav: Record<string, number>; times: Record<string, Rec[]>; chain: Record<string, Rec[]>; mine: Record<string, Mine[]> }
// Las versiones anteriores guardaban solo números
const fix = (m: Record<string, any[]>) => Object.fromEntries(Object.entries(m ?? {}).map(([k, v]) => [k, v.map((x: any) => (typeof x === 'number' ? { t: x, d: 0, a: 0 } : x))]));
function load(key: string): Store {
  try { const r = { fav: {}, times: {}, chain: {}, mine: {}, ...JSON.parse(localStorage.getItem(key) || '{}') }; return { ...r, times: fix(r.times), chain: fix(r.chain) }; }
  catch { return { fav: {}, times: {}, chain: {}, mine: {} }; }
}
function loadPicked(cfg: TrainerCfg): string[] {
  try { const a = JSON.parse(localStorage.getItem(cfg.pickKey) || 'null'); if (Array.isArray(a) && a.length) return a.filter((x) => x in cfg.options); } catch { /* nada */ }
  return Object.keys(cfg.options);
}
/** Estado interno del cubo → escrito con tus caras (U = tu color de arriba). */
export function toUserFrame(cubeState: string): string {
  return canon(cubeState.split('').map((c) => shown(c)).join(''));
}

/** Estado escrito con tus colores (U = tu color de arriba) → estado interno del cubo. */
function toCubeFrame(userState: string): string {
  return canon(userState.split('').map((c) => toCubeFace(c)).join(''));
}

/** Junta giros seguidos de la misma cara (R R → R2, R R' → nada). */
function simplify(moves: string[]): string[] {
  const out: string[] = [];
  for (const m of moves) {
    const p = parseMove(m); if (!p) continue;
    const last = out.length ? parseMove(out[out.length - 1]) : null;
    if (last && last.face === p.face) {
      const q = (((last.quarters + p.quarters) % 4) + 4) % 4;
      out.pop();
      if (q === 1) out.push(p.face); else if (q === 2) out.push(p.face + '2'); else if (q === 3) out.push(p.face + "'");
    } else out.push(m);
  }
  return out;
}

export class Trainer {
  readonly ids: string[];
  constructor(readonly cfg: TrainerCfg) {
    this.ids = Object.keys(cfg.options);
    this.picked = loadPicked(cfg);
    this.list = this.ids.filter((id) => loadStore()[cfg.lib + id]?.s === 'learning');
    this.store = load(cfg.storeKey);
    this.caseId = cfg.first;
  }
  mode = $state<Mode>('single');
  phase = $state<Phase>('idle');
  /** Casos elegidos para practicar. */
  picked = $state<string[]>([]);
  /** Tu lista de casos por aprender (la misma marca "Aprendiendo" de la biblioteca). */
  list = $state<string[]>([]);
  shuffle = $state(true);
  store = $state<Store>({ fav: {}, times: {}, chain: {}, mine: {} });

  caseId = $state('');
  /** Guía para armar el caso. */
  setup = $state<string[]>([]);
  setupAt = $state(0);       // giros ya hechos de la guía
  half = $state(false);      // mitad de un giro doble
  private halfDir = 0;
  fixes = $state<string[]>([]);
  computing = $state(false);
  /** Seguidos: cuántas repeticiones van y cuántas tocan. */
  reps = $state(0);
  repsNeeded = $state(0);
  repTimes = $state<number[]>([]);
  /** Tiempo. */
  t0 = $state(0);
  lastTime = $state<number | null>(null);
  auf = $state('');          // giro de U que falta al terminar
  running = $state(false);

  /** Giros hechos desde que empezó el intento (para poder deshacerlos). */
  done = $state<string[]>([]);
  /** Regresando al caso después de un error. */
  recovering = $state(false);
  private queue: string[] = [];
  private target = SOLVED;
  private chainStates: string[] = [];
  private off: (() => void) | null = null;
  private nextTimer: ReturnType<typeof setTimeout> | null = null;
  private tRep = 0;

  // ---------- Algoritmo elegido ----------
  /** Cuál usas en ese caso (su identificador). */
  algIndex(id: string): number { const k = this.store.fav[id] ?? 0; return this.optionsOf(id).some((o) => o.k === k) ? k : 0; }
  algOf(id: string): string { return this.algByKey(id, this.algIndex(id)); }
  /** Los que trae la app y después los tuyos. */
  optionsOf(id: string): Option[] {
    return [...this.cfg.options[id].map((alg, k) => ({ k, alg, mine: false })),
      ...(this.store.mine[id] ?? []).filter((m) => !m.x).map((m) => ({ k: m.k, alg: m.alg, mine: true }))];
  }
  /** El texto de un algoritmo por su identificador, aunque ya lo hayas borrado (para tus tiempos viejos). */
  algByKey(id: string, k: number): string {
    return (k >= 100 ? this.store.mine[id]?.find((m) => m.k === k)?.alg : undefined) ?? this.cfg.options[id][k] ?? this.cfg.options[id][0];
  }
  isDeleted(id: string, k: number) { return k >= 100 && !this.optionsOf(id).some((o) => o.k === k); }
  hasMine(id: string) { return this.optionsOf(id).some((o) => o.mine); }
  usesMine(id: string) { return this.algIndex(id) >= 100; }
  /** Tu promedio con un algoritmo en particular (últimos 12, uno por uno). */
  avgWith(id: string, k: number): { n: number; avg: number } | null {
    const xs = (this.store.times[id] ?? []).filter((r) => r.a === k);
    const last = xs.slice(-12);
    return last.length ? { n: xs.length, avg: last.reduce((a, r) => a + r.t, 0) / last.length } : null;
  }
  /** ¿Ya está en la lista de ese caso? */
  findSame(id: string, alg: string): Option | null { return this.optionsOf(id).find((o) => sameAlg(o.alg, alg)) ?? null; }

  /** Agrega un algoritmo tuyo y lo deja como el que usas. */
  addMine(id: string, alg: string) {
    const list = this.store.mine[id] ?? [];
    // Si lo habías borrado, regresa con sus tiempos
    const old = list.find((m) => m.x && sameAlg(m.alg, alg));
    const k = old?.k ?? Math.max(99, ...list.map((m) => m.k)) + 1;
    this.store.mine = { ...this.store.mine, [id]: old ? list.map((m) => (m === old ? { k, alg } : m)) : [...list, { k, alg }] };
    this.setFav(id, k);
  }
  editMine(id: string, k: number, alg: string) {
    // Si ya tiene tiempos, el corregido es otro algoritmo: los tiempos se quedan con el que los hizo
    if ([...(this.store.times[id] ?? []), ...(this.store.chain[id] ?? [])].some((r) => r.a === k)) {
      const used = this.algIndex(id);
      this.removeMine(id, k); this.addMine(id, alg);
      if (used !== k) this.setFav(id, used);
      return;
    }
    this.store.mine = { ...this.store.mine, [id]: (this.store.mine[id] ?? []).map((m) => (m.k === k ? { k, alg } : m)) };
    this.changed(id);
  }
  removeMine(id: string, k: number) {
    const timed = [...(this.store.times[id] ?? []), ...(this.store.chain[id] ?? [])].some((r) => r.a === k);
    const list = this.store.mine[id] ?? [];
    this.store.mine = { ...this.store.mine, [id]: timed ? list.map((m) => (m.k === k ? { ...m, x: true as const } : m)) : list.filter((m) => m.k !== k) };
    if (this.store.fav[id] === k) this.store.fav = { ...this.store.fav, [id]: 0 };
    this.changed(id);
  }
  /** Se guardó un cambio en ese caso: si lo estás practicando, se vuelve a armar. */
  private changed(id: string) {
    this.save();
    if (id === this.caseId && this.running) void this.prepare();
  }
  get alg() { return this.algOf(this.caseId); }
  setFav(id: string, i: number) {
    this.store.fav = { ...this.store.fav, [id]: i };
    this.changed(id);
  }
  /** Estado del caso con tus colores (para el dibujo 3D) e interno del cubo. */
  userCase(id = this.caseId) { return caseFor(this.algOf(id)); }
  cubeCase(id = this.caseId) { return toCubeFrame(this.userCase(id)); }
  orderOf(id = this.caseId) { return orderOf(this.algOf(id)); }

  /** Practicar solo unos casos (los de un consejo) sin perder tu selección de siempre. */
  focused = $state(false);
  private before: string[] = [];
  focus(ids: string[]) {
    const ok = ids.filter((id) => this.ids.includes(id));
    if (!ok.length) return;
    if (!this.focused) this.before = [...this.picked];
    this.focused = true; this.picked = ok;
  }
  unfocus() { if (this.focused) { this.picked = this.before; this.focused = false; } }

  setPicked(ids: string[]) {
    this.focused = false;
    this.picked = ids;
    try { localStorage.setItem(this.cfg.pickKey, JSON.stringify(ids)); } catch { /* sin espacio */ }
  }
  inList(id: string) { return this.list.includes(id); }
  toggleList(id: string) {
    const st = loadStore();
    const k = this.cfg.lib + id;
    const on = !this.inList(id);
    st[k] = { ...st[k], s: on ? 'learning' : (st[k]?.s === 'learning' ? null : st[k]?.s ?? null) };
    saveStore(st);
    this.list = on ? [...this.list, id] : this.list.filter((x) => x !== id);
  }
  /** Ya me lo sé: sale de la lista y queda marcado en la biblioteca. */
  markKnown(id: string) {
    const st = loadStore(); const k = this.cfg.lib + id;
    st[k] = { ...st[k], s: 'known' }; saveStore(st);
    this.list = this.list.filter((x) => x !== id);
  }

  private save() { try { localStorage.setItem(this.cfg.storeKey, JSON.stringify($state.snapshot(this.store))); } catch { /* sin espacio */ } }
  entriesOf(id: string, mode: Mode = this.mode): Rec[] { return (mode === 'single' ? this.store.times[id] : this.store.chain[id]) ?? []; }
  timesOf(id: string, mode: Mode = this.mode) { return this.entriesOf(id, mode).map((r) => r.t); }
  /** Borra un tiempo (por su posición en la lista de ese caso). */
  removeTime(id: string, mode: Mode, i: number) {
    const list = mode === 'single' ? 'times' : 'chain';
    const arr = [...(this.store[list][id] ?? [])]; arr.splice(i, 1);
    this.store[list] = { ...this.store[list], [id]: arr };
    this.save();
  }
  clearTimes(id: string | null, mode: Mode) {
    const list = mode === 'single' ? 'times' : 'chain';
    if (id) { const m = { ...this.store[list] }; delete m[id]; this.store[list] = m; } else this.store[list] = {};
    this.save();
  }
  /** Datos para el respaldo. */
  exportData() { return $state.snapshot(this.store); }
  importData(d: any) {
    if (!d || typeof d !== 'object') return;
    // Los del respaldo conservan su identificador (sus tiempos lo usan); los que solo están en este
    // teléfono se agregan después con uno nuevo
    const mine: Record<string, Mine[]> = {};
    const fav: Record<string, number> = { ...this.store.fav };
    for (const id of this.ids) {
      const theirs: Mine[] = (Array.isArray(d.mine?.[id]) ? d.mine[id] : []).filter((m: any) => m && m.k >= 100 && typeof m.alg === 'string')
        .filter((m: any) => { const r = readAlg(m.alg); if (!r.ok) return false; const s = solves(r.alg); return s.kind === this.cfg.kind && s.id === id; })
        .map((m: any) => ({ k: m.k, alg: m.alg, ...(m.x ? { x: true as const } : {}) }));
      const list = [...theirs];
      for (const m of this.store.mine[id] ?? []) {
        const same = list.find((o) => sameAlg(o.alg, m.alg));
        if (same) { if (!m.x) delete same.x; if (fav[id] === m.k) fav[id] = same.k; continue; }
        const k = list.some((o) => o.k === m.k) ? Math.max(99, ...list.map((o) => o.k)) + 1 : m.k;
        if (fav[id] === m.k) fav[id] = k;
        list.push({ ...m, k });
      }
      if (list.length) mine[id] = list;
      if (typeof d.fav?.[id] === 'number') fav[id] = d.fav[id];
    }
    this.store = { fav, times: fix(d.times), chain: fix(d.chain), mine };
    this.save();
  }
  bestOf(id: string, mode: Mode = this.mode) { const t = this.timesOf(id, mode); return t.length ? Math.min(...t) : null; }
  avgOf(id: string, mode: Mode = this.mode) { const t = this.timesOf(id, mode).slice(-12); return t.length ? t.reduce((a, b) => a + b, 0) / t.length : null; }

  // ---------- Sesión ----------
  start(id?: string) {
    this.stop();
    if (!this.picked.length) this.picked = [...this.ids];
    this.queue = [];
    if (id) this.caseId = id; else this.caseId = this.nextId();
    this.running = true;
    this.off = cube.on({
      move: (m: string) => this.onMove(m),
      facelets: () => this.check(),
    }) as any;
    void this.prepare();
  }

  stop() {
    this.off?.(); this.off = null;
    if (this.nextTimer) clearTimeout(this.nextTimer);
    this.running = false;
    this.phase = 'idle';
  }

  skip() { if (this.running) { this.caseId = this.nextId(); void this.prepare(); } }

  private nextId(): string {
    if (!this.queue.length) {
      this.queue = [...this.picked];
      if (this.shuffle) for (let i = this.queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]]; }
      // que no repita el mismo justo al rehacer la fila
      if (this.queue.length > 1 && this.queue[0] === this.caseId) this.queue.push(this.queue.shift()!);
    }
    return this.queue.shift()!;
  }

  /** Arma la guía para dejar el cubo listo (el caso, o resuelto en modo seguidos). */
  async prepare() {
    this.lastTime = null; this.auf = '';
    this.reps = 0; this.repTimes = []; this.done = []; this.recovering = false;
    this.fixes = []; this.half = false; this.setupAt = 0;
    if (this.mode === 'single') this.target = this.cubeCase();
    else {
      this.target = SOLVED;
      const alg = this.algOf(this.caseId);
      this.repsNeeded = orderOf(alg);
      if (!this.repsNeeded) {
        // Este algoritmo tarda demasiadas repeticiones en volver a resuelto: se practica uno por uno
        toast.say('Este algoritmo no vuelve a resuelto repitiéndolo; lo practicas uno por uno');
        this.mode = 'single';
        return this.prepare();
      }
      this.chainStates = [];
      let s = SOLVED;
      for (let k = 1; k <= this.repsNeeded; k++) { s = canon(applyAlg(s, alg)); this.chainStates.push(toCubeFrame(s)); }
    }
    const live = cube.status === 'connected' || cube.status === 'demo';
    if (!live) { this.setup = []; this.phase = 'ready'; return; }
    if (this.matchesTarget()) { this.setup = []; this.phase = 'ready'; return; }
    this.phase = 'setup';
    this.computing = true;
    const want = this.target, from = cube.facelets;
    try {
      let path: string[] | null = null;
      // Desde resuelto, si el algoritmo es solo de caras, armar el caso con su inverso (más corto y natural)
      if (this.mode === 'single' && aufTo(from) !== null) {
        const toks = this.algOf(this.caseId).split(/\s+/);
        if (toks.every((t) => /^[URFDLB](2|')?$/.test(t))) {
          const inv = toks.slice().reverse().map(invertMove).map((t) => toCubeFace(t[0]) + t.slice(1));
          const pre = aufTo(from)!;
          const cand = simplify([...(pre ? [pre] : []), ...inv]);
          if (applyMoves(from, cand.join(' ')) === want) path = cand;
        }
      }
      if (!path) path = await movesBetween(from, want);
      if (this.target !== want) return;  // cambió mientras calculaba
      this.setup = simplify(path);
    } catch {
      toast.say('No pude leer el estado del cubo; resuélvelo y vuelve a intentar');
      this.setup = [];
    } finally { this.computing = false; }
    this.check();
  }

  private matchesTarget() {
    const c = cube.facelets;
    // En seguidos el cubo debe quedar exacto: un giro de U de más cambia todas las repeticiones
    if (this.mode === 'chain') return c === this.target;
    return c === this.target;
  }

  /** Giro que toca hacer ahora (para la flecha del cubo 3D). */
  get hint(): string | null {
    if (this.phase !== 'setup') return null;
    if (this.fixes.length) return this.fixes[0];
    const m = this.setup[this.setupAt];
    if (!m) return null;
    return this.half ? m[0] + (m.endsWith("'") ? "'" : '') : m;
  }

  // ---------- Giros del cubo ----------
  private onMove(m: string) {
    if (this.phase === 'setup') this.guide(m);
    else if (this.phase === 'ready') {
      this.phase = 'solving';
      this.done = [m];
      const now = performance.now();
      // Al volver de un error en modo seguidos, se sigue con las repeticiones que ya iban
      if (!(this.mode === 'chain' && this.reps > 0)) this.t0 = now;
      this.tRep = now;
      this.afterSolveMove();
    } else if (this.phase === 'solving') { this.done = [...this.done, m]; this.afterSolveMove(); }
    else if (this.phase === 'done' && this.mode === 'single') {
      // Si empieza a girar antes de que salga el siguiente, se prepara ya
      if (this.nextTimer) { clearTimeout(this.nextTimer); this.nextTimer = null; this.caseId = this.nextId(); void this.prepare(); }
    }
  }

  private guide(m: string) {
    const p = parseMove(m)!;
    if (this.fixes.length) {
      const f = parseMove(this.fixes[0])!;
      if (f.face === p.face) {
        const q = (((f.quarters - p.quarters) % 4) + 4) % 4;
        const rest = q === 0 ? [] : [q === 1 ? p.face : q === 2 ? p.face + '2' : p.face + "'"];
        this.fixes = [...rest, ...this.fixes.slice(1)];
      } else this.fixes = [invertMove(m), ...this.fixes];
    } else {
      const want = this.setup[this.setupAt];
      const w = want ? parseMove(want)! : null;
      if (w && w.face === p.face && Math.abs(w.quarters) === 2) {
        // Un giro doble se puede hacer como dos cuartos en el mismo sentido
        if (!this.half) this.half = true;
        else if (p.quarters === this.halfDir) { this.half = false; this.setupAt++; sTap(); }
        else this.half = false;   // regresó: vuelve a empezar ese giro
        this.halfDir = p.quarters;
      } else if (w && w.face === p.face && w.quarters === p.quarters && !this.half) { this.setupAt++; sTap(); }
      else this.fixes = [invertMove(m)];
    }
    if (this.fixes.length > 3) { void this.prepare(); return; }
    this.check();
  }

  /** ¿Ya quedó el cubo como debe? (por si los giros se contaron distinto) */
  private check() {
    if (this.phase === 'solving' && (cube.status === 'connected' || cube.status === 'demo')) { this.afterSolveMove(); return; }
    if (this.phase === 'setup' && this.matchesTarget()) {
      this.phase = 'ready'; this.fixes = []; this.half = false; this.recovering = false;
      sTap();
    }
  }

  private afterSolveMove() {
    const c = cube.facelets;
    if (this.mode === 'chain') {
      // ¿Llegó a la siguiente repetición? (se acepta que falte un giro de U)
      const k = this.reps;
      const want = this.chainStates[k];
      if (want && this.sameMaybeAuf(c, want)) {
        const now = performance.now();
        this.repTimes = [...this.repTimes, now - this.tRep];
        this.tRep = now;
        this.reps = k + 1;
        this.done = [];
        if (this.reps >= this.repsNeeded) return this.finish(aufTo(c) ?? '');
        sTap();
      }
      return;
    }
    const u = aufTo(c);
    if (u !== null) this.finish(u);
    // OLL: basta con que la cara de arriba quede toda de su color (aunque el PLL no quede resuelto)
    else if (this.cfg.kind === 'oll' && isPurePll(toUserFrame(c))) this.finish('');
  }

  private sameMaybeAuf(a: string, b: string) {
    for (const u of ['', 'U', 'U2', "U'"]) if ((u ? applyMove(a, parseMove(u)!) : a) === b) return true;
    return false;
  }

  /** Sin cubo: tocar para empezar y para terminar. */
  tap() {
    if (this.phase === 'ready') { this.phase = 'solving'; this.t0 = performance.now(); }
    else if (this.phase === 'solving') this.finish('');
    else if (this.phase === 'done') { this.caseId = this.nextId(); void this.prepare(); }
  }

  private finish(auf: string) {
    // En modo seguidos el total es la suma de repeticiones (no cuenta lo que tardaste en corregir)
    const t = this.mode === 'chain' && this.repTimes.length ? this.repTimes.reduce((a, b) => a + b, 0) : performance.now() - this.t0;
    this.lastTime = t; this.auf = auf;
    this.phase = 'done';
    const id = this.caseId;
    const list = this.mode === 'single' ? 'times' : 'chain';
    const prevBest = this.bestOf(id);
    const arr = [...(this.store[list][id] ?? []), { t: Math.round(t), d: Date.now(), a: this.algIndex(id) }].slice(-500);
    this.store[list] = { ...this.store[list], [id]: arr };
    this.save();
    if (prevBest != null && t < prevBest) { sRecord(); toast.say(`Récord de ${id}: ${fmt(t)}`); } else sSolved();
    if (this.mode === 'single' && settings.v.pllAuto) {
      this.nextTimer = setTimeout(() => { this.nextTimer = null; if (this.running && this.phase === 'done') { this.caseId = this.nextId(); void this.prepare(); } }, 1600);
    }
  }

  /** Cuántos giros de cara tiene el algoritmo (M cuenta como 2, las rotaciones no cuentan). */
  get algMoves(): number {
    return this.algOf(this.caseId).split(/\s+/).reduce((n, t) => n + (/^[xyz]/.test(t) ? 0 : /^[MES]/.test(t) ? 2 : 1), 0);
  }
  /** ¿Parece que se equivocó? (muchos más giros de los que lleva el algoritmo) */
  get suspect(): boolean {
    if (this.phase !== 'solving') return false;
    const per = this.mode === 'chain' ? this.algMoves * (this.reps + 1) : this.algMoves;
    return this.done.length > per + 6;
  }

  /** Me equivoqué: giros para regresar al caso (o a la última repetición) sin armarlo desde cero. */
  async recover() {
    if (this.phase !== 'solving') return;
    const want = this.mode === 'single' ? this.cubeCase() : (this.reps > 0 ? this.chainStates[this.reps - 1] : SOLVED);
    const from = cube.facelets;
    // Opción 1: deshacer lo que hiciste (natural si fueron pocos giros)
    const undo = simplify(this.done.slice().reverse().map(invertMove));
    let path: string[] | null = applyMoves(from, undo.join(' ')) === want || (this.mode === 'chain' && this.sameMaybeAuf(applyMoves(from, undo.join(' ')), want)) ? undo : null;
    // Opción 2: el camino más corto que calcula el solucionador
    this.phase = 'setup'; this.recovering = true; this.computing = true;
    this.target = want; this.setupAt = 0; this.fixes = []; this.half = false; this.done = [];
    try {
      const short = await movesBetween(from, want);
      if (!path || short.length < path.length) path = simplify(short);
    } catch { /* se queda con deshacer */ }
    this.computing = false;
    this.setup = path ?? [];
    if (this.mode === 'single') { this.lastTime = null; }
    this.check();
  }

  /** Siguiente caso (botón). */
  next() { if (this.nextTimer) clearTimeout(this.nextTimer); this.caseId = this.nextId(); void this.prepare(); }
  /** Otra vez el mismo caso. */
  again() { if (this.nextTimer) clearTimeout(this.nextTimer); void this.prepare(); }
}

export const pll = new Trainer(PLL_CFG);
export const oll = new Trainer(OLL_CFG);
