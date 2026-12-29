// El editor de algoritmos es uno solo y se abre desde la biblioteca o el entrenador.
import type { Trainer } from './pll/trainer.svelte';

class AlgEdit {
  open = $state(false);
  /** Caso para el que se anota; null = que la app lo reconozca sola. */
  t = $state.raw<Trainer | null>(null);
  id = $state<string | null>(null);
  /** Algoritmo tuyo que se está corrigiendo. */
  k = $state<number | null>(null);
  /** A quién avisar de lo guardado. */
  private after: ((t: Trainer, id: string) => void) | null = null;

  add(t: Trainer | null, id: string | null, after?: (t: Trainer, id: string) => void) { this.t = t; this.id = id; this.k = null; this.after = after ?? null; this.open = true; }
  edit(t: Trainer, id: string, k: number) { this.t = t; this.id = id; this.k = k; this.after = null; this.open = true; }
  saved(t: Trainer, id: string) { this.open = false; this.after?.(t, id); this.after = null; }
  close() { this.open = false; }
}
export const algEdit = new AlgEdit();
