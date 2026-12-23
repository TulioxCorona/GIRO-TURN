// Trabajo pesado en ratos libres: nunca mientras se abre la app ni a media animación.
const ric = (f: () => void, timeout: number) =>
  typeof requestIdleCallback === 'function' ? void requestIdleCallback(() => f(), { timeout }) : void setTimeout(f, 60);

/** Corre f cuando la app esté desocupada (o a más tardar en `timeout` ms). */
export const whenIdle = (f: () => void, delay = 0, timeout = 2500) => { if (delay) setTimeout(() => ric(f, timeout), delay); else ric(f, timeout); };

/** Procesa la lista de uno en uno, dejando respirar a la pantalla. Devuelve cómo cancelarlo. */
export function idleEach<T>(items: T[], each: (x: T) => boolean | void, done: () => void): () => void {
  let i = 0, off = false;
  const step = () => {
    if (off) return;
    const t0 = performance.now();
    while (i < items.length && performance.now() - t0 < 7) if (each(items[i++]) === false) i = items.length;
    if (i < items.length) ric(step, 200); else done();
  };
  ric(step, 600);
  return () => { off = true; };
}
