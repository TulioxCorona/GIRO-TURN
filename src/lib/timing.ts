// Tiempos de los giros: el reloj interno del cubo es más preciso, pero a veces un giro
// recuperado llega con una marca absurda. Estas funciones lo detectan y lo corrigen.

/** Deja los tiempos en orden: un tiempo mayor que el de un giro posterior se baja a ese. */
export function monotonic(times: number[]): number[] {
  const out = [...times];
  for (let i = out.length - 2; i >= 0; i--) if (out[i] > out[i + 1]) out[i] = out[i + 1];
  for (let i = 0; i < out.length; i++) if (out[i] < 0 || !isFinite(out[i])) out[i] = i ? out[i - 1] : 0;
  return out;
}

/**
 * Elige entre los tiempos del cubo y los de llegada al teléfono.
 * Si los del cubo van fuera de orden o se alejan más de 1.5 s de la llegada, se usan los de llegada.
 */
export function chooseTimes(cubeTimes: (number | null)[], localTimes: number[]): number[] {
  const ok = cubeTimes.every((t, i) =>
    t != null && isFinite(t) && (i === 0 || t >= (cubeTimes[i - 1] as number)) && Math.abs(t - localTimes[i]) < 1500);
  return ok ? (cubeTimes as number[]) : monotonic(localTimes);
}
