<script lang="ts">
  import { timer } from '../lib/timer.svelte';
  import { shown } from '../lib/notation';
  import { settings } from '../lib/settings.svelte';
  import { db } from '../lib/db.svelte';

  const dark = new Set(['U', 'D', 'F', 'L']);
  let g = $derived(timer.guide);
  let guided = $derived(timer.smart && timer.phase === 'scrambling');
  // Correcciones en orden de ejecución, juntando dos cuartos iguales en un "2"
  let fixes = $derived([...g.fixes].reverse());
  let started = $derived(g.idx > 0 || !!g.half || g.fixes.length > 0);
</script>

<div class="wrap">
  {#if timer.phase === 'loading'}
    <p class="status">Preparando mezcla…</p>
  {:else if db.puzzle !== '333'}
    <p class="plain" class:minx={db.puzzle === 'minx'} class:big={db.puzzle === '555' || db.puzzle === '666'}>{timer.scramble}</p>
  {:else}
    {#if guided && fixes.length}
      <div class="fix" role="alert">
        <span>Deshaz</span>
        {#each fixes as f}<b class="chip fixchip">{shown(f)}</b>{/each}
      </div>
    {/if}
    <div class="chips" class:quiet={!guided && timer.phase !== 'scrambling'}>
      {#each g.tokens as t, i}
        {@const state = !guided ? 'plain' : i < g.idx ? 'done' : i === g.idx ? 'current' : 'todo'}
        <span
          class="chip {state}"
          class:half={state === 'current' && g.half}
          class:darktext={dark.has(t[0])}
          style="--c: var(--c-{t[0]})"
        >{(settings.v.top, settings.v.front, shown(t))}</span>
      {/each}
    </div>
    {#if guided && !started}
      <p class="status">
        Haz el primer giro de la mezcla para empezar. Antes de eso puedes jugar con el cubo libremente.
        {#if timer.warnUnsolved}<br />Tu cubo no está resuelto: la mezcla partirá de como está.{/if}
      </p>
    {:else if guided}
      <p class="status">
        Haz la mezcla con tu cubo: {Math.min(g.idx, g.tokens.length)} de {g.tokens.length}
        <button class="link" onclick={() => timer.skipScramble()}>Ya está mezclado</button>
      </p>
    {/if}
  {/if}
</div>

<style>
  .wrap { padding: 0 18px; display: flex; flex-direction: column; gap: 12px; min-height: 120px; }
  .plain { white-space: pre-line; text-align: center; font-weight: 650; font-size: 18px; line-height: 1.5; word-spacing: 3px; user-select: text; -webkit-user-select: text; }
  .plain.big { font-size: 15px; }
  .plain.minx { font-size: 13px; line-height: 1.55; text-align: left; font-variant-numeric: tabular-nums; }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; }
  .chips.quiet { opacity: .45; }
  .chip {
    min-width: 38px; height: 36px; padding: 0 6px;
    border-radius: 8px; display: grid; place-items: center;
    font-weight: 700; font-size: 17px; font-stretch: 108%;
    background: var(--panel); color: var(--ink);
    transition: background .15s, color .15s, opacity .15s;
  }
  .chip.done { background: transparent; color: var(--ink-3); }
  .chip.current { background: var(--c); color: #fff; transform: translateY(-2px); box-shadow: 0 4px 0 rgba(0,0,0,.25); }
  .chip.current.darktext { color: #13202C; }
  .chip.current.half { background: linear-gradient(90deg, var(--c) 50%, var(--panel-2) 50%); }
  .status { color: var(--ink-2); font-size: 14px; text-align: center; line-height: 1.4; }
  .status.warn { color: var(--warn); }
  .link { color: var(--ink); text-decoration: underline; text-underline-offset: 3px; margin-left: 10px; font-size: 14px; min-height: 32px; }
  .fix {
    display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap;
    background: rgba(232, 64, 58, .14); border-radius: var(--r-m); padding: 8px 12px;
    color: var(--ink); font-weight: 650; font-size: 15px;
  }
  .fixchip { background: var(--bad); color: #fff; }
</style>
