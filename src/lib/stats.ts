// Cálculos con las reglas de la WCA.
export type Penalty = 'ok' | '+2' | 'dnf';

export interface Solve {
  id: string;
  session: string;
  date: number;          // ms desde 1970
  time: number;          // ms, sin penalización
  penalty: Penalty;
  scramble: string;
  moves?: [string, number][]; // giro y ms desde el inicio
  smart: boolean;        // medido con el cubo inteligente
  inspection?: number;   // ms de inspección usados
  /** Estado real del cubo justo antes del primer giro (Kociemba). */
  start?: string;
  /** Giroscopio durante la resolución: [ms, x, y, z, w, ms, x, …], relativo a la orientación al empezar. */
  gyro?: number[];
  /** Sin cubo: final de cruz, F2L y OLL marcado con toques (ms desde el inicio). */
  splits?: number[];
  /** Escrito a mano. */
  typed?: boolean;
}

/** Tiempo efectivo en ms; Infinity si es DNF. */
export function eff(s: Solve): number {
  if (s.penalty === 'dnf') return Infinity;
  return s.time + (s.penalty === '+2' ? 2000 : 0);
}

/**
 * Promedio de n (Ao5, Ao12, Ao100) de las últimas n resoluciones.
 * Se quitan el 5 % mejor y peor (mínimo 1 de cada lado). Más DNF de los que se
 * pueden quitar hacen el promedio DNF.
 */
export function averageOf(times: number[], n: number): number | null {
  if (times.length < n) return null;
  const last = times.slice(-n);
  const trim = Math.max(1, Math.ceil(n * 0.05));
  const sorted = [...last].sort((a, b) => a - b);
  const kept = sorted.slice(trim, n - trim);
  if (kept.some((t) => t === Infinity)) return Infinity;
  return kept.reduce((a, b) => a + b, 0) / kept.length;
}

export function mean(times: number[]): number | null {
  const ok = times.filter((t) => t !== Infinity);
  if (!ok.length) return null;
  return ok.reduce((a, b) => a + b, 0) / ok.length;
}

/** Mejor promedio de n en toda la lista. */
export function bestAverage(times: number[], n: number): number | null {
  let best: number | null = null;
  for (let i = n; i <= times.length; i++) {
    const a = averageOf(times.slice(i - n, i), n);
    if (a !== null && (best === null || a < best)) best = a;
  }
  return best;
}

/** Ao12 móvil para cada punto (null hasta tener 12). */
export function rolling(times: number[], n: number): (number | null)[] {
  return times.map((_, i) => averageOf(times.slice(Math.max(0, i + 1 - n), i + 1), n));
}

export function fmt(ms: number | null | undefined, digits = 2): string {
  if (ms == null) return '—';
  if (ms === Infinity) return 'DNF';
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  const ss = digits === 2 ? (Math.floor(s * 100) / 100).toFixed(2) : s.toFixed(digits);
  return m > 0 ? `${m}:${ss.padStart(digits + 3, '0')}` : ss;
}

export function fmtSolve(s: Solve): string {
  if (s.penalty === 'dnf') return 'DNF';
  return fmt(eff(s)) + (s.penalty === '+2' ? '+' : '');
}
