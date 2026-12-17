<script lang="ts">
  import { cube, type MoveEntry } from '../lib/cube.svelte';
  import { shown } from '../lib/notation';
  import { settings } from '../lib/settings.svelte';

  /** Sin props muestra todos los giros del cubo; con `moves`, solo esos (una resolución). */
  let { moves = null, count = null }: { moves?: MoveEntry[] | null; count?: number | null } = $props();
  let list = $derived(moves ?? cube.moves);
  let total = $derived(count ?? (moves ? moves.length : cube.moveCount));

  let strip: HTMLDivElement;
  const dark = new Set(['U', 'D', 'F', 'L']); // caras claras: texto oscuro

  $effect(() => {
    list.length;
    queueMicrotask(() => strip && (strip.scrollLeft = strip.scrollWidth));
  });

  // Giros por segundo de los últimos 3 segundos
  let tps = $derived.by(() => {
    const ms = list;
    if (ms.length < 2) return 0;
    const end = ms[ms.length - 1].t;
    const recent = ms.filter((m) => end - m.t < 3000);
    if (recent.length < 2) return 0;
    return (recent.length - 1) / ((end - recent[0].t) / 1000);
  });
</script>

<div class="ticker">
  <div class="meta">
    <span class="count display num">{total}</span>
    <span class="lbl">{total === 1 ? 'giro' : 'giros'}</span>
    {#if tps > 0}
      <span class="tps num">{tps.toFixed(1)} por segundo</span>
    {/if}
  </div>
  <div class="strip" bind:this={strip}>
    {#if list.length === 0}
      <p class="empty">Gira una cara y aparecerá aquí.</p>
    {/if}
    {#each list.slice(-60) as m (m.id)}
      <span
        class="tile"
        class:darktext={dark.has(m.face)}
        style="--c: var(--c-{m.face})"
      >{(settings.v.top, settings.v.front, shown(m.move))}</span>
    {/each}
  </div>
</div>

<style>
  .ticker { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
  .meta { display: flex; align-items: baseline; gap: 8px; padding: 0 22px; }
  .count { font-size: 30px; }
  .lbl { color: var(--ink-2); font-size: 15px; }
  .tps { margin-left: auto; color: var(--ink-2); font-size: 14px; }

  .strip {
    display: flex; gap: 6px; min-width: 0;
    overflow-x: auto; scrollbar-width: none;
    padding: 2px 22px 4px;
    height: 48px; align-items: center;
    mask-image: linear-gradient(90deg, transparent 0, #000 40px, #000 100%);
  }
  .strip::-webkit-scrollbar { display: none; }
  .empty { color: var(--ink-3); font-size: 15px; margin-left: 18px; }

  .tile {
    flex: 0 0 auto;
    min-width: 40px; height: 40px; padding: 0 8px;
    border-radius: 9px;
    background: var(--c);
    color: #fff;
    font-weight: 750; font-size: 17px; font-stretch: 110%;
    display: grid; place-items: center;
    box-shadow: inset 0 -3px 0 rgba(0,0,0,.18);
    animation: pop .16s ease-out;
  }
  .tile.darktext { color: #13202C; }
  .tile:last-child { outline: 2px solid var(--ink); outline-offset: 2px; }

  @keyframes pop { from { transform: translateY(6px) scale(.85); opacity: 0; } }
</style>
