// Genera mezclas de estado aleatorio (como las oficiales de la WCA) sin trabar la interfaz.
// @ts-ignore: cubejs no trae tipos
import Cube from 'cubejs';

let ready = false;

self.onmessage = (e: MessageEvent<{ id: number }>) => {
  if (!ready) { Cube.initSolver(); ready = true; }
  const scramble: string = Cube.scramble();
  (self as any).postMessage({ id: e.data.id, scramble });
};
