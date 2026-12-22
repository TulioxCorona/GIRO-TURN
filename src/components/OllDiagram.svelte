<script lang="ts">
  /**
   * Dibujo de un caso de OLL visto desde arriba: 3×3 de la cara de arriba y una tira por
   * lado. `pattern`: 21 valores (9 de arriba y 3 de F, R, B, L) — true = color de arriba.
   */
  import { toCubeFace } from '../lib/notation';
  import { settings } from '../lib/settings.svelte';
  let { pattern, size = 44 }: { pattern: boolean[]; size?: number } = $props();
  let topC = $derived((settings.v.top, `var(--c-${toCubeFace('U')})`));
  const c = 9, g = 1.2, edge = 3.2; // celda, separación, grosor de las tiras
  const o = edge + g;               // dónde empieza la cara de arriba
  const top = (i: number) => ({ x: o + (i % 3) * (c + g), y: o + Math.floor(i / 3) * (c + g) });
  // Tiras laterales en el orden de cada cara vista desde afuera
  const W = o * 2 + 3 * c + 2 * g;
  const strips = [
    // F (abajo, izquierda→derecha)
    (k: number) => ({ x: o + k * (c + g), y: W - edge, w: c, h: edge }),
    // R (derecha, abajo→arriba)
    (k: number) => ({ x: W - edge, y: o + (2 - k) * (c + g), w: edge, h: c }),
    // B (arriba, derecha→izquierda)
    (k: number) => ({ x: o + (2 - k) * (c + g), y: 0, w: c, h: edge }),
    // L (izquierda, arriba→abajo)
    (k: number) => ({ x: 0, y: o + k * (c + g), w: edge, h: c }),
  ];
</script>

<svg viewBox="0 0 {W} {W}" width={size} height={size} aria-hidden="true" style="--top-c: {topC}">
  {#each pattern.slice(0, 9) as on, i}
    {@const p = top(i)}
    <rect x={p.x} y={p.y} width={c} height={c} rx="1.6" class:on />
  {/each}
  {#each [0, 1, 2, 3] as f}
    {#each [0, 1, 2] as k}
      {@const r = strips[f](k)}
      {#if pattern[9 + f * 3 + k]}<rect x={r.x} y={r.y} width={r.w} height={r.h} rx="1" class="on" />{/if}
    {/each}
  {/each}
</svg>

<style>
  rect { fill: var(--panel-2); }
  rect.on { fill: var(--top-c); }
</style>
