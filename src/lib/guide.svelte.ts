// Guía de giros para llevar el cubo a un estado (mezclas, armar casos).
// Marca el giro que toca, acepta los dobles como dos cuartos, y si te equivocas te dice qué deshacer.
import { applyMove, parseMove, invertMove } from './cube-state';

export class Guide {
  moves = $state<string[]>([]);
  at = $state(0);
  half = $state(false);
  fixes = $state<string[]>([]);
  private halfDir = 0;

  /** Estado del cubo después de cada giro de la guía (si se sabe de dónde se parte). */
  private path: string[] = [];

  set(moves: string[], from?: string) {
    this.moves = moves; this.at = 0; this.half = false; this.fixes = [];
    this.path = from ? moves.reduce((a, m) => [...a, applyMove(a[a.length - 1], parseMove(m)!)], [from]) : [];
  }

  /**
   * El cubo confirmó su estado y no era el esperado (se perdió un giro por Bluetooth):
   * si está en algún punto de la guía, sigue desde ahí. Devuelve false si no está en el camino.
   */
  sync(state: string): boolean {
    const i = this.path.lastIndexOf(state);
    if (i < 0) return false;
    this.at = i; this.half = false; this.fixes = [];
    return true;
  }
  get done() { return !this.fixes.length && this.at >= this.moves.length; }

  /** Giro que toca ahora (para la flecha del cubo 3D). */
  get hint(): string | null {
    if (this.fixes.length) return this.fixes[0];
    const m = this.moves[this.at];
    if (!m) return null;
    return this.half ? m[0] + (m.endsWith("'") ? "'" : '') : m;
  }

  /** Procesa un giro del cubo. Devuelve true si avanzó en la guía. */
  step(m: string): boolean {
    const p = parseMove(m)!;
    if (this.fixes.length) {
      const f = parseMove(this.fixes[0])!;
      if (f.face === p.face) {
        const q = (((f.quarters - p.quarters) % 4) + 4) % 4;
        const rest = q === 0 ? [] : [q === 1 ? p.face : q === 2 ? p.face + '2' : p.face + "'"];
        this.fixes = [...rest, ...this.fixes.slice(1)];
      } else this.fixes = [invertMove(m), ...this.fixes];
      return false;
    }
    const want = this.moves[this.at];
    const w = want ? parseMove(want)! : null;
    if (w && w.face === p.face && Math.abs(w.quarters) === 2) {
      if (!this.half) { this.half = true; this.halfDir = p.quarters; return false; }
      if (p.quarters === this.halfDir) { this.half = false; this.at++; return true; }
      this.half = false; return false;
    }
    if (w && w.face === p.face && w.quarters === p.quarters && !this.half) { this.at++; return true; }
    this.fixes = [invertMove(m)];
    return false;
  }
}
