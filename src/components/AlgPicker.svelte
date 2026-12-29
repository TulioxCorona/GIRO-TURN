<script lang="ts">
  import type { Trainer } from '../lib/pll/trainer.svelte';
  import { algEdit } from '../lib/algedit.svelte';
  import { fmt } from '../lib/stats';
  import { sTap } from '../lib/sound';

  /** Los algoritmos de un caso: elegir el que usas y anotar, corregir o borrar los tuyos. */
  let { t, id, onsheet = false }: { t: Trainer; id: string; onsheet?: boolean } = $props();
  let opts = $derived(t.optionsOf(id));
  let use = $derived(t.algIndex(id));
  let sure = $state<number | null>(null);
  $effect(() => { id; sure = null; });
  // Solo se compara si ya practicaste con más de uno
  let avgs = $derived(new Map(opts.map((o) => [o.k, t.avgWith(id, o.k)])));
  let fastest = $derived.by(() => {
    const xs = opts.map((o) => ({ k: o.k, a: avgs.get(o.k) })).filter((x) => x.a && x.a.n >= 5);
    return xs.length > 1 ? xs.reduce((m, x) => (x.a!.avg < m.a!.avg ? x : m)).k : null;
  });
  function drop(k: number) {
    if (sure !== k) { sure = k; return; }
    t.removeMine(id, k); sure = null; sTap();
  }
</script>

<ul class:onsheet>
  {#each opts as o (o.k)}
    {@const a = avgs.get(o.k)}
    <li class:on={use === o.k}>
      <button class="pickb" onclick={() => { t.setFav(id, o.k); sure = null; sTap(); }} aria-pressed={use === o.k}>
        <span class="radio"></span>
        <code>{o.alg}</code>
        {#if use === o.k || o.mine || a}
          <small>
            {#if use === o.k}<b class="u">El que uso</b>{/if}
            {#if o.mine}<b>Mío</b>{/if}
            {#if a}<span class="num">Promedio {fmt(a.avg)}</span>{/if}
            {#if fastest === o.k}<b class="u">El más rápido</b>{/if}
          </small>
        {/if}
      </button>
      {#if o.mine}
        <div class="own">
          <button onclick={() => algEdit.edit(t, id, o.k)}>Corregir</button>
          <button class="bad" class:sure={sure === o.k} onclick={() => drop(o.k)}>{sure === o.k ? 'Toca otra vez para borrar' : 'Borrar'}</button>
        </div>
      {/if}
    </li>
  {/each}
</ul>
<button class="add" class:onsheet onclick={() => { algEdit.add(t, id); sTap(); }}>
  <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>Anotar un algoritmo mío
</button>

<style>
  ul { list-style: none; display: flex; flex-direction: column; gap: 5px; --bg: var(--panel); }
  ul.onsheet, .add.onsheet { --bg: var(--panel-2); }
  li { border-radius: var(--r-m); background: var(--bg); }
  li.on { box-shadow: inset 0 0 0 2px var(--ok); }
  .pickb { width: 100%; display: grid; grid-template-columns: 20px 1fr; align-items: center; gap: 4px 10px; text-align: left; padding: 11px 12px; min-height: 46px; }
  .radio { width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 2px var(--ink-3); }
  li.on .radio { box-shadow: inset 0 0 0 5px var(--ok); }
  code { font-family: inherit; font-size: 15px; font-weight: 600; line-height: 1.45; word-spacing: 2px; }
  small { grid-column: 2; display: flex; flex-wrap: wrap; gap: 2px 12px; font-size: 12.5px; color: var(--ink-2); }
  small b { font-weight: 650; }
  small .u { color: var(--ok); }
  .own { display: flex; gap: 4px; padding: 0 8px 6px 34px; margin-top: -4px; }
  .own button { min-height: 40px; padding: 0 8px; font-size: 13.5px; font-weight: 650; color: var(--ink-2); border-radius: 8px; }
  .own .bad { color: var(--bad); }
  .own .sure { background: var(--bad); color: #fff; padding: 0 12px; }
  .add { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; margin-top: 6px; border-radius: var(--r-m); box-shadow: inset 0 0 0 1.5px var(--line); font-size: 14.5px; font-weight: 650; }
  .add svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; }
</style>
