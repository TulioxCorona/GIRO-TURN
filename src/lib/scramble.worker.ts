// Genera mezclas de estado aleatorio (como las oficiales de la WCA) y resuelve estados,
// sin trabar la interfaz.
// @ts-ignore: cubejs no trae tipos
import Cube from 'cubejs';

let ready = false;

self.onmessage = (e: MessageEvent<{ id: number; solve?: string; to?: string; random?: boolean }>) => {
  if (e.data.random) {
    // Estado al azar (como las mezclas oficiales), sin resolver nada
    (self as any).postMessage({ id: e.data.id, scramble: Cube.random().asString() });
    return;
  }
  if (!ready) { Cube.initSolver(); ready = true; }
  if (e.data.solve != null && e.data.to != null) {
    // Giros m que llevan del estado C al estado T: C·m = T, o sea m = C⁻¹·T.
    // Se resuelve X = T⁻¹·C (resolver X da X⁻¹ = C⁻¹·T).
    let out = 'ERROR';
    try {
      const C = Cube.fromString(e.data.solve), T = Cube.fromString(e.data.to);
      const tInv = new Cube().move(T.solve() || '');
      const X = tInv.multiply(C);
      const m = X.isSolved() ? '' : X.solve();
      if (C.clone().move(m || '').asString() === T.asString()) out = m;
    } catch { out = 'ERROR'; }
    (self as any).postMessage({ id: e.data.id, scramble: out });
    return;
  }
  if (e.data.solve != null) {
    let solution = '';
    try { solution = Cube.fromString(e.data.solve).solve(); } catch { solution = 'ERROR'; }
    (self as any).postMessage({ id: e.data.id, scramble: solution });
    return;
  }
  const scramble: string = Cube.scramble();
  (self as any).postMessage({ id: e.data.id, scramble });
};
