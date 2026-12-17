<script lang="ts">
  import { fmt } from '../lib/stats';
  import type { PhaseId } from '../lib/cfop/analysis';

  /** Barra apilada de las 4 fases, con su nombre y tiempo debajo de cada tramo. */
  let { phases }: { phases: { id: PhaseId; name: string; time: number }[] } = $props();
  let total = $derived(phases.reduce((a, p) => a + p.time, 0) || 1);
</script>

<div class="wrap" role="img" aria-label={phases.map((p) => `${p.name} ${fmt(p.time)}`).join(', ')}>
  <div class="bar">
    {#each phases as p}
      {#if p.time > 0}
        <span class="seg" style="flex-grow: {p.time}; background: var(--ph-{p.id})"></span>
      {/if}
    {/each}
  </div>
  <div class="labels">
    {#each phases as p}
      <div class="lab">
        <i style="background: var(--ph-{p.id})"></i>
        <span class="n">{p.name}</span>
        <b class="num">{fmt(p.time)}</b>
        <small class="num">{Math.round((p.time / total) * 100)} %</small>
      </div>
    {/each}
  </div>
</div>

<style>
  .wrap { display: flex; flex-direction: column; gap: 10px; }
  .bar { display: flex; gap: 2px; height: 14px; }
  .seg { flex-basis: 0; min-width: 4px; height: 100%; }
  .seg:first-child { border-radius: 7px 0 0 7px; }
  .seg:last-child { border-radius: 0 7px 7px 0; }
  .seg:only-child { border-radius: 7px; }
  .labels { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .lab { display: grid; grid-template-columns: 10px 1fr; column-gap: 6px; align-items: center; }
  .lab i { width: 10px; height: 10px; border-radius: 3px; grid-row: span 3; align-self: start; margin-top: 3px; }
  .n { font-size: 12px; color: var(--ink-2); }
  .lab b { font-size: 16px; font-weight: 700; }
  .lab small { font-size: 12px; color: var(--ink-3); }
</style>
