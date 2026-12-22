<script lang="ts">
  import Sheet from './Sheet.svelte';
  import { comp, type Round } from '../lib/comp.svelte';
  import { fmt } from '../lib/stats';

  /** Resultado de la ronda oficial y tus rondas anteriores. */
  let { open, onclose }: { open: boolean; onclose: () => void } = $props();
  let r = $derived(comp.result);
  const t = (x: number) => (x === Infinity ? 'DNF' : fmt(x));
  // En la lista de 5, el mejor y el peor van entre paréntesis, como en las hojas de la WCA
  function marks(rd: Round) {
    const s = [...rd.times].map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x);
    return { lo: s[0].i, hi: s[4].i };
  }
  let pb = $derived(comp.pb);
  let isPb = $derived(!!r && !!pb && r.d === pb.d);
</script>

<Sheet {open} {onclose} title="Ronda oficial">
  {#if r}
    {@const m = marks(r)}
    <div class="res">
      <small>Tu promedio de 5</small>
      <b class="display num">{t(r.avg)}</b>
      {#if isPb}<span class="pb">Tu mejor ronda</span>{/if}
    </div>
    <ol class="five num">
      {#each r.times as x, i}<li class:paren={i === m.lo || i === m.hi}>{i === m.lo || i === m.hi ? `(${t(x)})` : t(x)}</li>{/each}
    </ol>
    <p class="sub">Se quitan el mejor y el peor intento (entre paréntesis) y se promedian los 3 de en medio. Mejor intento: {t(r.best)}.</p>
  {/if}
  {#if comp.history.length}
    <h3>Tus rondas</h3>
    <ul class="hist">
      {#each comp.history.slice(0, 20) as h, i}
        <li class:pb={pb && h.d === pb.d}>
          <b class="num">{t(h.avg)}</b>
          <span class="num">{h.times.map(t).join('  ')}</span>
          <small>{new Date(h.d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}</small>
          <button onclick={() => comp.remove(i)} aria-label="Borrar ronda del {new Date(h.d).toLocaleDateString('es-MX')}">
            <svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  <button class="go" onclick={() => { onclose(); comp.start(); }}>Otra ronda</button>
</Sheet>

<style>
  .res { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 0 10px; }
  .res small { color: var(--ink-2); font-size: 14px; }
  .res b { font-size: 60px; line-height: 1.05; }
  .pb { background: var(--c-D); color: #1a1405; font-weight: 750; font-size: 13px; padding: 4px 12px; border-radius: 999px; margin-top: 4px; }
  .five { list-style: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
  .five li { text-align: center; background: var(--panel-2); border-radius: 10px; padding: 10px 0; font-weight: 700; font-size: 15px; }
  .five li.paren { color: var(--ink-2); font-weight: 600; }
  .sub { color: var(--ink-2); font-size: 13px; line-height: 1.4; margin-top: 10px; }
  h3 { font-size: 15px; margin: 16px 0 8px; }
  .hist { list-style: none; display: flex; flex-direction: column; gap: 4px; }
  .hist li { display: grid; grid-template-columns: 70px 1fr auto 36px; align-items: center; gap: 8px; background: var(--panel-2); border-radius: var(--r-m); padding: 6px 4px 6px 12px; }
  .hist li.pb { box-shadow: inset 3px 0 0 var(--c-D); }
  .hist b { font-size: 16px; }
  .hist span { color: var(--ink-2); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hist small { color: var(--ink-3); font-size: 12px; }
  .hist button { width: 36px; height: 36px; display: grid; place-items: center; color: var(--ink-3); }
  .hist svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .go { width: 100%; min-height: 50px; margin-top: 14px; border-radius: var(--r-m); background: var(--ok); color: #fff; font-weight: 700; }
</style>
