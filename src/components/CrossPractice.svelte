<script lang="ts">
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import CubeView from './CubeView.svelte';
  import ScrambleNet from './ScrambleNet.svelte';
  import CrossPlayer from './CrossPlayer.svelte';
  import Sheet from './Sheet.svelte';
  import ViewTurns from './ViewTurns.svelte';
  import { cross, LEVELS, type ColorPick, type Level } from '../lib/cross/trainer.svelte';
  import { getView } from '../lib/view';
  import { shown, toCubeFace } from '../lib/notation';
  import { fmt } from '../lib/stats';
  import { glide } from '../lib/glide';
  import { sTap } from '../lib/sound';
  import type { Face } from '../lib/cube-state';

  let { onclose }: { onclose: () => void } = $props();
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let optsOpen = $state(false);
  let histOpen = $state(false);
  let player = $state<number | null>(null);   // qué solución se está viendo en 3D
  let now = $state(performance.now());
  let confirmClear = $state(false);

  onMount(() => {
    let raf = 0;
    const loop = () => { now = performance.now(); cross.tick(now); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    cross.start();
    return () => { cancelAnimationFrame(raf); cross.stop(); getView().setHint(null); };
  });
  $effect(() => { getView().setHint(cross.phase === 'setup' ? cross.guide.hint : null); });
  $effect(() => { cross.result; player = null; });

  const NAMES: Record<Face, string> = { U: 'blanco', D: 'amarillo', F: 'verde', B: 'azul', R: 'rojo', L: 'naranja' };
  const colorName = (f: Face) => NAMES[f];
  const FEM: Record<Face, string> = { U: 'blanca', D: 'amarilla', F: 'verde', B: 'azul', R: 'roja', L: 'naranja' };
  const crossName = (f: Face) => FEM[f];
  let pickLabel = $derived(cross.color === 'any' ? 'Neutral' : cross.color === 'bottom' ? `Cruz ${crossName(cross.bottomFace())}` : `Cruz ${crossName(cross.color as Face)}`);
  const LEVEL_NAMES: Record<Level, string> = { any: 'Cualquiera', easy: 'Fácil', mid: 'Media', hard: 'Difícil' };

  let inspLeft = $derived(cross.inspectAt ? Math.max(0, 15 - (now - cross.inspectAt) / 1000) : 15);
  let elapsed = $derived(cross.phase === 'solving' ? now - cross.t0 : cross.result?.time ?? 0);
  let r = $derived(cross.result);
  let verdict = $derived(!r || !r.moves ? '' : r.moves <= r.opt ? '¡Óptima!' : r.moves - r.opt <= 2 ? 'Muy cerca' : 'Se puede más corta');
  let s = $derived(cross.summary);

  function setColor(c: ColorPick) { cross.color = c; cross.savePrefs(); sTap(); }
  function setLevel(l: Level) { cross.level = l; cross.savePrefs(); sTap(); }
  function closeOpts() { optsOpen = false; void cross.next(); }

  const when = (d: number) => new Date(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) + ', ' + new Date(d).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
</script>

<div class="cross" in:fly|global={{ x: 60, duration: still ? 0 : 280, easing: (t) => 1 - Math.pow(1 - t, 3) }} out:fly|global={{ x: 60, duration: still ? 0 : 200 }}>
  <header>
    <button class="x" onclick={onclose} aria-label="Cerrar práctica de cruz"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
    <h2>Práctica de cruz</h2>
    <button class="hist" onclick={() => (histOpen = true)} aria-label="Historial">
      <svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2" /></svg>
    </button>
  </header>

  <button class="opts" onclick={() => (optsOpen = true)}>
    <span class="dot" style="background: {cross.color === 'any' ? 'conic-gradient(var(--c-U) 0 60deg, var(--c-R) 0 120deg, var(--c-F) 0 180deg, var(--c-D) 0 240deg, var(--c-L) 0 300deg, var(--c-B) 0)' : `var(--c-${cross.color === 'bottom' ? cross.bottomFace() : cross.color})`}"></span>
    <b>{pickLabel}</b>
    <span class="lvl">{LEVEL_NAMES[cross.level]}{cross.level !== 'any' ? ` (${LEVELS[cross.level][0]}${LEVELS[cross.level][1] !== LEVELS[cross.level][0] ? `–${LEVELS[cross.level][1]}` : ''} giros)` : ''}</span>
    <svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg>
  </button>

  {#if cross.live && cross.phase !== 'done'}
    <div class="live">
      <CubeView />
      <div class="turns"><ViewTurns compact onturn={(d, g) => getView().turnView(d, g)} /></div>
    </div>
  {:else if cross.scramble.length && cross.phase !== 'done'}
    <div class="manual">
      <div class="chips">{#each cross.scramble as m}<span class="chip">{shown(m)}</span>{/each}</div>
      <ScrambleNet scramble={cross.scramble.join(' ')} size={12} />
    </div>
  {/if}

  <section class="panel">
    {#if cross.phase === 'loading' || cross.computing}
      <p class="step">Preparando la mezcla…</p>
    {:else if cross.phase === 'setup'}
      <p class="step">Mezcla tu cubo</p>
      {#if cross.guide.fixes.length}
        <div class="chips"><span class="chip fix">Deshaz</span>{#each cross.guide.fixes as f}<span class="chip cur">{shown(f)}</span>{/each}</div>
      {:else}
        <div class="chips">
          {#each cross.guide.moves as m, i}
            <span class="chip" class:done={i < cross.guide.at} class:cur={i === cross.guide.at} class:halfc={i === cross.guide.at && cross.guide.half}>{shown(m)}</span>
          {/each}
        </div>
      {/if}
    {:else if cross.phase === 'inspect'}
      <p class="step">{cross.live ? 'Planea tu cruz; el tiempo empieza con tu primer giro' : cross.inspectAt ? 'Planea tu cruz y toca para empezar' : 'Mezcla tu cubo y toca para empezar a planear'}</p>
      {#if cross.inspectAt}<div class="big num" class:late={inspLeft < 3}>{Math.ceil(inspLeft)}</div>{/if}
      {#if cross.showOpt}<p class="sub">La cruz {cross.color === 'any' ? 'más corta' : ''} se puede en <b>{cross.optimal} giros</b></p>{/if}
    {:else if cross.phase === 'solving'}
      <div class="big num run">{fmt(elapsed)}</div>
      {#if cross.live}<p class="sub num">{cross.moves} {cross.moves === 1 ? 'giro' : 'giros'}</p>{:else}<p class="sub">Toca al terminar la cruz</p>{/if}
    {:else if cross.phase === 'done' && r}
      <div class="big num">{fmt(r.time)}</div>
      {#if r.moves}
        <div class="cmp">
          <div><small>Tus giros</small><b class="num">{r.moves}</b></div>
          <div class="bars" aria-hidden="true">
            <span class="b you" style="width: {Math.min(100, (r.moves / Math.max(r.moves, r.opt, 1)) * 100)}%"></span>
            <span class="b opt" style="width: {(r.opt / Math.max(r.moves, r.opt, 1)) * 100}%"></span>
          </div>
          <div><small>Óptimo</small><b class="num">{r.opt}</b></div>
        </div>
        <p class="verdict" class:good={r.moves <= r.opt}>{verdict}{r.insp ? `   Planeaste ${fmt(r.insp)}` : ''}</p>
      {/if}
      {#if cross.color === 'any' || r.color !== (cross.color === 'bottom' ? cross.bottomFace() : cross.color)}
        <p class="sub">Hiciste la cruz {crossName(r.color)}{r.best.includes(r.color) ? ', la más corta.' : `; la más corta era la ${r.best.map(crossName).join(' o la ')} (${cross.optimal} giros).`}</p>
      {/if}
      <h3>Soluciones óptimas, con el {colorName(r.color)} abajo</h3>
      <ul class="sols">
        {#each r.sols as sol, k}
          <li>
            <span class="toks">{#each sol as m}<span class="tok">{cross.show(m, r.color)}</span>{/each}</span>
            <button class="see" onclick={() => (player = player === k ? null : k)} aria-expanded={player === k}>{player === k ? 'Ocultar' : 'Ver en 3D'}</button>
          </li>
          {#if player === k}<li class="pl">{#key k}<CrossPlayer start={r.start} moves={sol} hold={cross.holdFor(r.color)} below />{/key}</li>{/if}
        {/each}
      </ul>
      <div class="acts">
        <button onclick={() => cross.again()}>Misma mezcla</button>
        <button class="main" onclick={() => cross.next()}>Siguiente</button>
      </div>
    {/if}
    {#if !cross.live && (cross.phase === 'inspect' || cross.phase === 'solving')}
      <button class="tapzone" onclick={() => cross.tap()} aria-label={cross.phase === 'solving' ? 'Detener' : 'Empezar'}></button>
    {/if}
  </section>

  {#if s}
    <button class="sum" onclick={() => (histOpen = true)}>
      <div><small>Promedio</small><b class="num">{fmt(s.avg)}</b></div>
      <div><small>Mejor</small><b class="num">{fmt(s.best)}</b></div>
      {#if s.optRate != null}<div><small>Óptimas</small><b class="num">{Math.round(s.optRate * 100)} %</b></div>{/if}
      {#if s.extra != null}<div><small>Giros de más</small><b class="num">{s.extra.toFixed(1)}</b></div>{/if}
    </button>
  {/if}
</div>

<Sheet open={optsOpen} onclose={closeOpts} title="Qué cruz practicar">
  <h4>Color</h4>
  <div class="colors">
    <button class:on={cross.color === 'bottom'} onclick={() => setColor('bottom')}>
      <span class="sw" style="background: var(--c-{cross.bottomFace()})"></span>El de abajo ({colorName(cross.bottomFace())})
    </button>
    <button class:on={cross.color === 'any'} onclick={() => setColor('any')}>
      <span class="sw any"></span>Neutral: cualquiera
    </button>
  </div>
  <div class="sws">
    {#each ['U', 'D', 'F', 'B', 'R', 'L'] as f}
      <button class="swb" class:on={cross.color === f} style="background: var(--c-{f})" onclick={() => setColor(f as Face)} aria-label="Cruz {crossName(f as Face)}" aria-pressed={cross.color === f}></button>
    {/each}
  </div>
  <p class="hint">Con "Neutral" cuenta la cruz que hagas, y te digo cuál era la más corta.</p>
  <h4>Nivel</h4>
  <div class="lv" use:glide={{ kind: 'soft' }}>
    {#each Object.keys(LEVEL_NAMES) as l}
      <button class:on={cross.level === l} onclick={() => setLevel(l as Level)}>{LEVEL_NAMES[l as Level]}{#if l !== 'any'}<small>{LEVELS[l as Level][0]}{LEVELS[l as Level][1] !== LEVELS[l as Level][0] ? `–${LEVELS[l as Level][1]}` : ''} giros</small>{/if}</button>
    {/each}
  </div>
  <label class="row">
    <span>Decirme los giros óptimos antes de empezar</span>
    <input type="checkbox" checked={cross.showOpt} onchange={(e) => { cross.showOpt = e.currentTarget.checked; cross.savePrefs(); }} />
  </label>
  <button class="okbtn" onclick={closeOpts}>Listo</button>
</Sheet>

<Sheet open={histOpen} onclose={() => { histOpen = false; confirmClear = false; }} title="Tus cruces">
  {#if !cross.history.length}
    <p class="hint">Aún no tienes cruces. Haz una y aparecerá aquí.</p>
  {:else}
    <ul class="hl">
      {#each cross.history.slice(0, 100) as h, i (h.d)}
        <li>
          <span class="sw" style="background: var(--c-{h.c})"></span>
          <b class="num">{fmt(h.t)}</b>
          <span class="mv num">{h.m ? `${h.m} giros, óptimo ${h.o}` : `óptimo ${h.o}`}</span>
          <small>{when(h.d)}</small>
          <button onclick={() => cross.removeRec(i)} aria-label="Borrar {fmt(h.t)}"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg></button>
        </li>
      {/each}
    </ul>
    <button class="danger" class:sure={confirmClear} onclick={() => { if (!confirmClear) confirmClear = true; else { cross.clearAll(); confirmClear = false; } }}>{confirmClear ? 'Toca otra vez para borrar todo' : 'Borrar todas'}</button>
  {/if}
</Sheet>

<style>
  /* En pantallas que se desplazan, nada se encoge: lo que no cabe se ve al desplazar */
  .cross > :global(*) { flex-shrink: 0; }
  .cross { position: fixed; inset: 0; z-index: 40; background: var(--mat); display: flex; flex-direction: column; gap: 10px; padding: calc(var(--safe-t) + 6px) 14px calc(var(--safe-b) + 12px); overflow-y: auto; }
  header { display: grid; grid-template-columns: 44px 1fr 44px; align-items: center; gap: 6px; }
  .x, .hist { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; }
  svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
  h2 { font-size: 19px; }
  .opts { display: flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 12px; border-radius: var(--r-m); background: var(--panel); text-align: left; }
  .opts b { font-size: 15px; }
  .opts .lvl { flex: 1; color: var(--ink-2); font-size: 13px; }
  .opts svg { width: 18px; height: 18px; }
  .dot { width: 16px; height: 16px; border-radius: 50%; flex: none; }
  .live { position: relative; height: 250px; background: var(--panel); border-radius: var(--r-m); overflow: hidden; flex: none; }
  .live :global(canvas) { width: 100%; height: 100%; display: block; }
  .turns { position: absolute; left: 0; right: 0; bottom: 6px; display: flex; justify-content: center; }
  .manual { display: flex; flex-direction: column; align-items: center; gap: 10px; background: var(--panel); border-radius: var(--r-m); padding: 12px; text-align: center; }
  .panel { position: relative; background: var(--panel); border-radius: var(--r-m); padding: 14px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; min-height: 130px; justify-content: center; }
  .step { font-weight: 650; font-size: 15px; }
  .sub { color: var(--ink-2); font-size: 14px; }
  .sub b { color: var(--ink); }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; }
  .chip { min-width: 38px; height: 38px; padding: 0 7px; border-radius: 9px; background: var(--panel-2); display: grid; place-items: center; font-weight: 750; font-size: 16px; }
  .chip.done { opacity: .3; }
  .chip.cur { background: var(--ink); color: var(--mat-deep); }
  .chip.halfc { box-shadow: inset 0 -4px 0 var(--ok); }
  .chip.fix { background: transparent; color: var(--c-L); font-size: 14px; }
  .big { font-size: 60px; line-height: 1; font-weight: 800; }
  .big.run { color: var(--ok); }
  .big.late { color: var(--c-L); }
  .cmp { width: 100%; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; margin-top: 4px; }
  .cmp div { display: flex; flex-direction: column; align-items: center; }
  .cmp small { color: var(--ink-2); font-size: 12px; }
  .cmp b { font-size: 26px; font-weight: 800; }
  .bars { display: flex !important; flex-direction: column; gap: 5px; align-items: stretch !important; }
  .b { height: 10px; border-radius: 5px; }
  .b.you { background: var(--ink-2); }
  .b.opt { background: var(--ok); }
  .verdict { font-weight: 700; font-size: 15px; color: var(--c-L); white-space: pre; }
  .verdict.good { color: var(--ok); }
  h3 { font-size: 14px; color: var(--ink-2); font-weight: 650; margin-top: 6px; align-self: flex-start; }
  .sols { list-style: none; width: 100%; display: flex; flex-direction: column; gap: 6px; }
  .sols li { display: flex; align-items: center; gap: 8px; background: var(--panel-2); border-radius: var(--r-m); padding: 8px 8px 8px 10px; }
  .sols li.pl { display: block; padding: 8px; }
  .toks { flex: 1; display: flex; flex-wrap: wrap; gap: 4px; }
  .tok { min-width: 32px; height: 32px; padding: 0 5px; border-radius: 7px; background: var(--panel); display: grid; place-items: center; font-weight: 750; font-size: 15px; }
  .see { min-height: 36px; padding: 0 12px; border-radius: 999px; background: var(--ink); color: var(--mat-deep); font-size: 13px; font-weight: 700; white-space: nowrap; }
  .acts { display: flex; gap: 8px; width: 100%; margin-top: 4px; }
  .acts button { flex: 1; min-height: 48px; border-radius: var(--r-m); background: var(--panel-2); font-weight: 700; }
  .acts .main { background: var(--ok); color: #fff; }
  .tapzone { position: absolute; inset: 0; background: transparent; }
  .sum { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; background: var(--panel); border-radius: var(--r-m); padding: 10px 4px; text-align: center; }
  .sum div { display: flex; flex-direction: column; gap: 2px; }
  .sum div + div { border-left: 1px solid var(--line); }
  .sum small { color: var(--ink-2); font-size: 12px; }
  .sum b { font-size: 17px; font-weight: 750; }
  h4 { font-size: 15px; margin: 4px 0 8px; }
  .colors { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .colors button { display: flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 12px; border-radius: var(--r-m); background: var(--panel-2); font-size: 14px; font-weight: 650; text-align: left; }
  .colors button.on, .swb.on { box-shadow: inset 0 0 0 2.5px var(--ok); }
  .sw { width: 16px; height: 16px; border-radius: 5px; flex: none; }
  .sw.any { background: conic-gradient(var(--c-U) 0 60deg, var(--c-R) 0 120deg, var(--c-F) 0 180deg, var(--c-D) 0 240deg, var(--c-L) 0 300deg, var(--c-B) 0); border-radius: 50%; }
  .sws { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-top: 6px; }
  .swb { height: 40px; border-radius: 10px; }
  .swb.on { box-shadow: 0 0 0 3px var(--panel), 0 0 0 5.5px var(--ok); }
  .hint { color: var(--ink-2); font-size: 13px; margin: 8px 0 12px; line-height: 1.4; }
  .lv { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; background: var(--panel-2); border-radius: var(--r-m); padding: 4px; --glide-bg: var(--ink); }
  .lv button { min-height: 48px; border-radius: 10px; font-weight: 700; font-size: 13px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; color: var(--ink-2); }
  .lv button.on { color: var(--mat-deep); }
  .lv small { font-size: 11px; font-weight: 600; opacity: .8; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 2px 0; font-size: 15px; }
  .row input { width: 22px; height: 22px; accent-color: var(--ok); flex: none; }
  .okbtn { width: 100%; min-height: 50px; margin-top: 14px; border-radius: var(--r-m); background: var(--ink); color: var(--mat-deep); font-weight: 700; }
  .hl { list-style: none; display: flex; flex-direction: column; gap: 4px; }
  .hl li { display: grid; grid-template-columns: 16px 64px 1fr 36px; grid-template-rows: auto auto; column-gap: 10px; align-items: center; background: var(--panel-2); border-radius: var(--r-m); padding: 7px 4px 7px 12px; }
  .hl li .sw { grid-row: span 2; }
  .hl b { font-size: 17px; grid-row: span 2; }
  .hl .mv { font-size: 13px; color: var(--ink); }
  .hl small { grid-column: 3; color: var(--ink-3); font-size: 12px; }
  .hl button { grid-column: 4; grid-row: 1 / span 2; width: 36px; height: 36px; display: grid; place-items: center; color: var(--ink-3); }
  .hl button svg { width: 18px; height: 18px; }
  .danger { width: 100%; min-height: 46px; margin-top: 12px; border-radius: var(--r-m); background: var(--panel-2); color: var(--bad); font-weight: 650; }
  .danger.sure { background: var(--bad); color: #fff; }
  /* Horizontal: el cubo y los botones a la izquierda, lo que toca hacer a la derecha */
  @media (orientation: landscape) and (max-height: 620px) {
    .cross { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-auto-rows: min-content; align-content: start; column-gap: 14px; padding-left: calc(var(--safe-l) + 14px); padding-right: calc(var(--safe-r) + 14px); }
    .cross > :global(*) { grid-column: 1; }
    .cross > .panel { grid-column: 2; grid-row: 1 / span 9; align-self: start; min-height: calc(100dvh - var(--safe-t) - var(--safe-b) - 18px); }
    .live { height: calc(100dvh - var(--safe-t) - var(--safe-b) - 134px); min-height: 170px; }
  }
</style>
