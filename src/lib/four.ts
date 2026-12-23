// El gesto de "siguiente" sin tocar el teléfono: la misma capa, cuatro cuartos seguidos hacia el mismo lado.
// El cubo queda igual que antes del gesto.
export class FourTurns {
  private last = ''; private n = 0; private at = 0;
  reset() { this.n = 0; this.last = ''; }
  /** Devuelve true en el cuarto giro. Entre giro y giro no puede pasar más de 1.5 s. */
  push(m: string, t = performance.now()): boolean {
    this.n = m === this.last && t - this.at < 1500 ? this.n + 1 : 1;
    this.last = m; this.at = t;
    if (this.n < 4) return false;
    this.reset();
    return true;
  }
}
