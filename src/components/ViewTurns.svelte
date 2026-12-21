<script lang="ts">
  import { sTap } from '../lib/sound';
  /** Giros rápidos de la vista: elige horizontal o vertical y gira 90° o 180°. */
  let { onturn, compact = false }: { onturn: (dir: 'h' | 'v', deg: number) => void; compact?: boolean } = $props();
  let dir = $state<'h' | 'v'>('h');
  const turn = (deg: number) => { onturn(dir, deg); sTap(); };
</script>

<div class="vt" class:compact role="group" aria-label="Girar la vista">
  <button class="dir" onclick={() => { dir = dir === 'h' ? 'v' : 'h'; sTap(); }} aria-label={dir === 'h' ? 'Giro horizontal; tocar para vertical' : 'Giro vertical; tocar para horizontal'}>
    <svg viewBox="0 0 24 24" class:v={dir === 'v'}><path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4" /></svg>
    {#if !compact}<span>{dir === 'h' ? 'Horizontal' : 'Vertical'}</span>{/if}
  </button>
  <button onclick={() => turn(dir === 'h' ? 90 : -90)} aria-label="Girar 90 grados hacia un lado">
    <svg viewBox="0 0 24 24"><path d="M9 7H5V3M5.5 7A8 8 0 1 1 4 13" /></svg>90°
  </button>
  <button onclick={() => turn(180)} aria-label="Girar 180 grados">180°</button>
  <button onclick={() => turn(dir === 'h' ? -90 : 90)} aria-label="Girar 90 grados hacia el otro lado">
    90°<svg viewBox="0 0 24 24"><path d="M15 7h4V3M18.5 7A8 8 0 1 0 20 13" /></svg>
  </button>
</div>

<style>
  .vt { display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px; background: color-mix(in srgb, var(--mat-deep) 80%, transparent); box-shadow: 0 2px 10px rgba(0, 0, 0, .18); }
  button { display: inline-flex; align-items: center; gap: 3px; min-height: 34px; min-width: 34px; padding: 0 8px; border-radius: 999px; font-size: 12px; font-weight: 700; color: var(--ink); justify-content: center; }
  button:active { background: var(--panel-2); }
  .dir { background: var(--panel-2); color: var(--ink); padding: 0 10px 0 8px; }
  .compact { gap: 0; padding: 2px; }
  .compact button { min-width: 30px; min-height: 32px; padding: 0 5px; font-size: 11px; gap: 1px; }
  .compact .dir { padding: 0 5px; }
  .compact svg { width: 14px; height: 14px; }
  svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; transition: transform .2s; }
  svg.v { transform: rotate(90deg); }
</style>
