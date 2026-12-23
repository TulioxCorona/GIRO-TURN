<script lang="ts">
  import { netCells } from '../lib/net';
  import { settings } from '../lib/settings.svelte';

  /** Dibujo plano de la mezcla, visto como sostienes el cubo. */
  let { scramble, size = 12, state }: { scramble: string; size?: number; state?: string } = $props();
  let cells = $derived((settings.v.top, settings.v.front, netCells(scramble, state)));
  const gap = 1.5;
  let u = $derived(size + gap);
</script>

<svg viewBox="0 0 {12 * u + 2 * gap} {9 * u + 2 * gap}" width={12 * u + 2 * gap} role="img" aria-label="Dibujo de la mezcla">
  {#each cells as k}
    <rect x={k.x * u + Math.floor(k.x / 3) * gap} y={k.y * u + Math.floor(k.y / 3) * gap} width={size} height={size} rx="2" fill="var(--c-{k.c})" />
  {/each}
</svg>

<style>
  svg { display: block; max-width: 100%; height: auto; }
</style>
