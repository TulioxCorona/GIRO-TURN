// Sesiones y resoluciones guardadas en el teléfono (IndexedDB). Nada sale del teléfono.
import { get, set } from 'idb-keyval';
import { whenIdle } from './idle';
import { eff, type Solve, type Penalty } from './stats';

import type { PuzzleId } from './puzzles';

export interface Session { id: string; name: string; created: number; puzzle?: PuzzleId }

/** Día local "AAAA-MM-DD". */
export function dayKey(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Días seguidos con al menos una resolución, terminando hoy (o ayer, si hoy aún no practicas). */
function streakOf(days: Record<string, number>): number {
  const d = new Date();
  if (!days[dayKey(d.getTime())]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days[dayKey(d.getTime())]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

const DAYS = 'giro.days';
function loadDays(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(DAYS) || '{}') || {}; } catch { return {}; }
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

class Db {
  sessions = $state<Session[]>([]);
  current = $state('');
  /**
   * De la sesión actual, de la más vieja a la más nueva. Va "raw": cada resolución trae miles de números
   * (giros y giroscopio) y vigilarlos uno por uno trababa la app varios segundos al abrir y al guardar.
   * Nunca se modifican por dentro: siempre se reemplaza la lista.
   */
  solves = $state.raw<Solve[]>([]);
  loaded = $state(false);

  times = $derived(this.solves.map(eff));

  /** Fechas (día local) con al menos una resolución, de todas las sesiones. */
  days = $state.raw<Record<string, number>>(loadDays());
  todayCount = $derived(this.days[dayKey(Date.now())] ?? 0);
  streak = $derived(streakOf(this.days));

  /** Todas las resoluciones de todas las sesiones, de la más vieja a la más nueva. */
  async loadAll(): Promise<Solve[]> {
    const all: Solve[] = [];
    for (const s of this.sessions) { const xs = s.id === this.current ? this.solves : (await get<Solve[]>('solves:' + s.id)) || []; for (const x of xs) all.push(x); }
    return all.sort((a, b) => a.date - b.date);
  }

  private async refreshDays() {
    const d: Record<string, number> = {};
    for (const s of await this.loadAll()) d[dayKey(s.date)] = (d[dayKey(s.date)] ?? 0) + 1;
    this.setDays(d);
  }
  private setDays(d: Record<string, number>) {
    this.days = d;
    try { localStorage.setItem(DAYS, JSON.stringify(d)); } catch { /* sin espacio: se recalcula al abrir */ }
  }

  async load() {
    let sessions = (await get<Session[]>('sessions')) || [];
    if (!sessions.length) {
      sessions = [{ id: uid(), name: 'Sesión 1', created: Date.now() }];
      await set('sessions', sessions);
    }
    this.sessions = sessions;
    const cur = (await get<string>('current')) || sessions[0].id;
    await this.open(sessions.some((s) => s.id === cur) ? cur : sessions[0].id);
    this.loaded = true;
    // El conteo por día ya se tiene de la última vez; se confirma cuando la app esté libre
    whenIdle(() => void this.refreshDays(), 900);
  }

  async open(id: string) {
    this.current = id;
    await set('current', id);
    this.solves = (await get<Solve[]>('solves:' + id)) || [];
  }

  private async save() {
    await set('solves:' + this.current, this.solves);
  }

  async add(s: Omit<Solve, 'id' | 'session'>): Promise<Solve> {
    const solve: Solve = { ...($state.snapshot(s) as typeof s), id: uid(), session: this.current };
    this.solves = [...this.solves, solve];
    await this.save();
    const k = dayKey(solve.date);
    this.setDays({ ...this.days, [k]: (this.days[k] ?? 0) + 1 });
    return solve;
  }

  async setPenalty(id: string, p: Penalty) {
    this.solves = this.solves.map((s) => (s.id === id ? { ...s, penalty: p } : s));
    await this.save();
  }

  async remove(id: string) {
    const gone = this.solves.find((s) => s.id === id);
    this.solves = this.solves.filter((s) => s.id !== id);
    await this.save();
    if (gone) {
      const k = dayKey(gone.date);
      this.setDays({ ...this.days, [k]: Math.max(0, (this.days[k] ?? 1) - 1) });
    }
  }

  /** Cubo de la sesión actual (las sesiones viejas son de 3x3). */
  puzzle = $derived<PuzzleId>(this.sessions.find((s) => s.id === this.current)?.puzzle ?? '333');

  async createSession(name: string, puzzle: PuzzleId = '333') {
    const s = { id: uid(), name: name.trim() || `Sesión ${this.sessions.length + 1}`, created: Date.now(), puzzle };
    this.sessions = [...this.sessions, s];
    await set('sessions', $state.snapshot(this.sessions));
    await this.open(s.id);
  }

  async renameSession(id: string, name: string) {
    this.sessions = this.sessions.map((s) => (s.id === id ? { ...s, name: name.trim() || s.name } : s));
    await set('sessions', $state.snapshot(this.sessions));
  }

  async deleteSession(id: string) {
    if (this.sessions.length <= 1) { this.solves = []; await this.save(); return; }
    this.sessions = this.sessions.filter((s) => s.id !== id);
    await set('sessions', $state.snapshot(this.sessions));
    await set('solves:' + id, []);
    if (this.current === id) await this.open(this.sessions[0].id);
    await this.refreshDays();
  }

  // ---------- Respaldo ----------

  async exportAll() {
    const all: Record<string, Solve[]> = {};
    for (const s of this.sessions) all[s.id] = (await get<Solve[]>('solves:' + s.id)) || [];
    return { app: 'Giro', version: 1, exported: Date.now(), sessions: $state.snapshot(this.sessions), solves: all };
  }

  async importAll(data: any): Promise<number> {
    if (data?.app !== 'Giro' || !Array.isArray(data.sessions)) throw new Error('El archivo no es un respaldo de Giro.');
    let count = 0;
    const sessions = [...this.sessions];
    for (const s of data.sessions as Session[]) {
      const incoming: Solve[] = data.solves?.[s.id] || [];
      const existing = (await get<Solve[]>('solves:' + s.id)) || [];
      const ids = new Set(existing.map((x) => x.id));
      const merged = [...existing, ...incoming.filter((x) => !ids.has(x.id))].sort((a, b) => a.date - b.date);
      count += merged.length - existing.length;
      await set('solves:' + s.id, merged);
      if (!sessions.some((x) => x.id === s.id)) sessions.push(s);
    }
    this.sessions = sessions;
    await set('sessions', $state.snapshot(sessions));
    await this.open(this.current);
    await this.refreshDays();
    return count;
  }
}

export const db = new Db();
