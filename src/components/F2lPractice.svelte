<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { fly, slide } from 'svelte/transition';
  import CubeView from './CubeView.svelte';
  import ScrambleNet from './ScrambleNet.svelte';
  import CrossPlayer from './CrossPlayer.svelte';
  import Sheet from './Sheet.svelte';
  import ViewTurns from './ViewTurns.svelte';
  import { f2l, type ColorPick } from '../lib/f2l/trainer.svelte';
  import { grayTop } from '../lib/f2l/review';
  import { pairColors } from '../lib/f2l/solver';
  import { applyMoves } from '../lib/cube-state';
  import { getView } from '../lib/view';
  import { shown, toCubeFace } from '../lib/notation';
  import { fmt } from '../lib/stats';
  import { glide } from '../lib/glide';
  import { sTap } from '../lib/sound';
  import { settings } from '../lib/settings.svelte';
  import type { Face } from '../lib/cube-state';

  let { onclose }: { onclose: () => void } = $props();
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let optsOpen = $state(false);
  let histOpen = $state(false);
  let openRow = $state<string | null>(null);   // qué par está abierto: 'm0'… (míos) o 'p0'… (solución corta)
  let planOpen = $state(false);
  let now = $state(performance.now());
  let confirmClear = $state(false);

  onMount(() => {
    let raf = 0;
    const loop = () => { if (f2l.phase === 'solving') now = performance.now(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    f2l.start();
    return () => { cancelAnimationFrame(raf); f2l.stop(); getView().setHint(null); };
  });
  $effect(() => { getView().setHint(f2l.phase === 'setup' ? f2l.guide.hint : null); });
  $effect(() => { f2l.result; openRow = null; planOpen = false; });

  const NAMES: Record<Face, string> = { U: 'blanco', D: 'amarillo', F: 'verde', B: 'azul', R: 'rojo', L: 'naranja' };
  const FEM: Record<Face, string> = { U: 'blanca', D: 'amarilla', F: 'verde', B: 'azul', R: 'roja', L: 'naranja' };
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const pairName = (c: [Face, Face]) => `${cap(NAMES[c[0]])} y ${NAMES[c[1]]}`;
  const pairsLabel = (n: number) => (n === 4 ? 'F2L completo' : n === 1 ? '1 par' : `${n} pares`);

  let elapsed = $derived(f2l.phase === 'solving' ? Math.max(0, now - f2l.t0) : f2l.result?.time ?? 0);
  let r = $derived(f2l.result);
  let s = $derived(f2l.summary);
  let slowest = $derived(r && r.rows.length > 1 ? r.rows.reduce((a, x, i) => (x.time > r!.rows[a].time ? i : a), 0) : -1);
  /** La solución corta, par por par, con el estado del que parte cada uno. */
  let planRows = $derived.by(() => {
    if (!r) return [];
    let st = r.start;
    return r.plan.pairs.map((p) => { const from = st; st = applyMoves(st, p.moves.join(' ')); return { colors: pairColors(f2l.face, p.pair), moves: p.moves, from }; });
  });

  let before = '';
  const prefs = () => `${f2l.color}|${f2l.pairs}`;
  function openOpts() { before = prefs(); optsOpen = true; }
  function setColor(c: ColorPick) { f2l.color = c; f2l.savePrefs(); sTap(); }
  function setPairs(n: number) { f2l.pairs = n; f2l.savePrefs(); sTap(); }
  function closeOpts() { optsOpen = false; if (prefs() !== before) void f2l.next(); }
  const toggle = (k: string) => { openRow = untrack(() => openRow) === k ? null : k; sTap(); };
  const when = (d: number) => new Date(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) + ', ' + new Date(d).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
</script>

{#snippet dots(c: [Face, Face])}<span class="duo" aria-hidden="true"><i style="background: var(--c-{c[0]})"></i><i style="background: var(--c-{c[1]})"></i></span>{/snippet}

{#snippet how(from: string, moves: string[])}
  {@const h = f2l.holdFor(moves)}
  <div class="how" transition:slide={{ duration: still ? 0 : 200 }}>
    <p class="hold">Cruz abajo, <b>{NAMES[h.front]} al frente</b></p>
    <CrossPlayer start={grayTop(from, f2l.face)} {moves} hold={h} />
  </div>
{/snippet}

<div class="f2l" in:fly|global={{ x: 60, duration: still ? 0 : 280, easing: (t) => 1 - Math.pow(1 - t, 3) }} out:fly|global={{ x: 60, duration: still ? 0 : 200 }}>
  <header>
    <button class="x" onclick={onclose} aria-label="Cerrar práctica de F2L"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
    <h2>Práctica de F2L</h2>
    <button class="hist" onclick={() => (histOpen = true)} aria-label="Historial">
      <svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2" /></svg>
    </button>
  </header>

  <button class="opts" onclick={openOpts}>
    <span class="dot" style="background: var(--c-{f2l.face})"></span>
    <b>{pairsLabel(f2l.pairs)}</b>
    <span class="lvl">con la cruz {FEM[f2l.face]} hecha</span>
    <svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg>
  </button>

  {#if f2l.live && f2l.phase !== 'done'}
    <div class="live">
      <CubeView />
      <div class="turns"><ViewTurns compact onturn={(d, g) => getView().turnView(d, g)} /></div>
    </div>
  {:else if !f2l.live && f2l.phase === 'ready'}
    <div class="manual">
      <p class="sub">Con la cruz y los 4 pares puestos, haz estos giros. La última capa puede estar como sea.</p>
      <div class="chips">{#each f2l.scramble as m}<span class="chip">{shown(m)}</span>{/each}</div>
      <ScrambleNet scramble="" state={grayTop(f2l.target, f2l.face)} size={12} />
    </div>
  {/if}

  <section class="panel">
    {#if f2l.phase === 'loading' || f2l.phase === 'idle'}
      <p class="step">Preparando la mezcla…</p>
    {:else if f2l.phase === 'setup'}
      <p class="step">{f2l.full ? 'Primero, una mezcla completa' : 'Haz estos giros'}</p>
      {#if f2l.guide.fixes.length}
        <div class="chips"><span class="chip fix">Deshaz</span>{#each f2l.guide.fixes as x}<span class="chip cur">{shown(x)}</span>{/each}</div>
      {:else}
        <div class="chips">
          {#each f2l.guide.moves as m, i}
            <span class="chip" class:done={i < f2l.guide.at} class:cur={i === f2l.guide.at} class:halfc={i === f2l.guide.at && f2l.guide.half}>{shown(m)}</span>
          {/each}
        </div>
      {/if}
      <p class="sub">{f2l.full ? 'Tu cubo quedará con la cruz hecha. Las siguientes serán cortas.' : 'La cruz no se deshace: solo se revuelven los pares.'}</p>
    {:else if f2l.phase === 'ready'}
      <p class="step">{f2l.live ? 'La cruz ya está: busca tu primer par' : 'Toca aquí para empezar'}</p>
      <div class="big num">{fmt(0)}</div>
      {#if f2l.live}<p class="sub">El tiempo empieza con tu primer giro</p>{/if}
    {:else if f2l.phase === 'solving'}
      <div class="big num run">{fmt(elapsed)}</div>
      {#if f2l.live}
        <div class="prog" role="img" aria-label="{f2l.inCount} de {f2l.pairs} pares">{#each Array(f2l.pairs) as _, i}<i class:on={i < f2l.inCount}></i>{/each}</div>
        <p class="sub num">{f2l.turns} {f2l.turns === 1 ? 'giro' : 'giros'}</p>
      {:else}<p class="sub">Toca al terminar</p>{/if}
    {:else if f2l.phase === 'done' && r}
      <div class="big num">{fmt(r.time)}</div>
      {#if r.record}<p class="verdict good">Tu mejor tiempo</p>{/if}
      {#if r.turns}
        <div class="stats">
          <div><b class="num">{r.turns}</b><small>giros</small></div>
          <div><b class="num">{(r.turns / Math.max(0.1, r.time / 1000)).toFixed(1)}</b><small>giros por s</small></div>
          <div><b class="num">{(r.idle / 1000).toFixed(1)} s</b><small>parado</small></div>
        </div>
        <h3>Tus pares, en el orden en que los metiste</h3>
        <ul class="rows">
          {#each r.rows as p, i}
            <li>
              <button class="row1" onclick={() => toggle('m' + i)} aria-expanded={openRow === 'm' + i} disabled={!p.short.length}>
                {@render dots(p.colors)}
                <span class="nm"><b>{pairName(p.colors)}</b><small class="num">{p.turns} {p.turns === 1 ? 'giro' : 'giros'}{p.short.length && p.turns > p.short.length ? `, se podía en ${p.short.length}` : ''}{p.pause >= 300 ? `, pausa de ${(p.pause / 1000).toFixed(1)} s` : ''}</small></span>
                <span class="tm num" class:slow={i === slowest}>{fmt(p.time)}</span>
                <svg class="car" class:up={openRow === 'm' + i} viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg>
              </button>
              {#if openRow === 'm' + i}{@render how(p.from, p.short)}{/if}
            </li>
          {/each}
        </ul>
      {/if}
      <button class="planb" onclick={() => { planOpen = !planOpen; openRow = null; }} aria-expanded={planOpen}>
        <span>Una solución corta: <b class="num">{r.plan.turns} giros</b></span>
        <svg class="car" class:up={planOpen} viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg>
      </button>
      {#if planOpen}
        <ul class="rows" transition:slide={{ duration: still ? 0 : 200 }}>
          {#each planRows as p, i}
            {@const h = f2l.holdFor(p.moves)}
            <li>
              <button class="row1" onclick={() => toggle('p' + i)} aria-expanded={openRow === 'p' + i}>
                {@render dots(p.colors)}
                <span class="nm"><b class="seq">{p.moves.map((m) => f2l.show(m, h)).join(' ')}</b><small>{pairName(p.colors)}, con el {NAMES[h.front]} al frente</small></span>
                <svg class="car" class:up={openRow === 'p' + i} viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg>
              </button>
              {#if openRow === 'p' + i}{@render how(p.from, p.moves)}{/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
    {#if !f2l.live && (f2l.phase === 'ready' || f2l.phase === 'solving')}
      <button class="tapzone" onclick={() => f2l.tap()} aria-label={f2l.phase === 'solving' ? 'Detener' : 'Empezar'}></button>
    {/if}
  </section>

  {#if f2l.phase === 'done'}
    <div class="acts">
      <button onclick={() => f2l.again()}>Repetir esta</button>
      <button class="main" onclick={() => f2l.next()}>Siguiente</button>
    </div>
    {#if f2l.live && settings.v.fourNext}<p class="tipline">También puedes pasar a la siguiente girando una capa 4 veces seguidas.</p>{/if}
  {:else if f2l.phase === 'ready' || f2l.phase === 'solving' || f2l.phase === 'setup'}
    <button class="other" onclick={() => f2l.next()}>Otra mezcla</button>
  {/if}

  {#if s}
    <button class="sum" onclick={() => (histOpen = true)}>
      <div><small>Promedio</small><b class="num">{fmt(s.avg)}</b></div>
      <div><small>Mejor</small><b class="num">{fmt(s.best)}</b></div>
      {#if s.turns != null}<div><small>Giros</small><b class="num">{s.turns.toFixed(1)}</b></div>{/if}
      {#if s.idle != null}<div><small>Parado</small><b class="num">{(s.idle / 1000).toFixed(1)} s</b></div>{/if}
    </button>
  {/if}
</div>

<Sheet open={optsOpen} onclose={closeOpts} title="Qué practicar">
  <h4>Cuántos pares</h4>
  <div class="lv" use:glide={{ kind: 'soft' }}>
    {#each [1, 2, 3, 4] as n}<button class:on={f2l.pairs === n} onclick={() => setPairs(n)}>{n}<small>{n === 4 ? 'completo' : n === 1 ? 'par' : 'pares'}</small></button>{/each}
  </div>
  <p class="hint">Con menos de 4, los demás pares ya vienen puestos. Sirve para practicar los últimos, que son los más difíciles de ver.</p>
  <h4>Color de la cruz</h4>
  <div class="colors one">
    <button class:on={f2l.color === 'bottom'} onclick={() => setColor('bottom')}>
      <span class="sw" style="background: var(--c-{toCubeFace('D')})"></span>El de abajo ({NAMES[toCubeFace('D')]})
    </button>
  </div>
  <div class="sws">
    {#each ['U', 'D', 'F', 'B', 'R', 'L'] as f}
      <button class="swb" class:on={f2l.color === f} style="background: var(--c-{f})" onclick={() => setColor(f as Face)} aria-label="Cruz {FEM[f as Face]}" aria-pressed={f2l.color === f}></button>
    {/each}
  </div>
  <button class="okbtn" onclick={closeOpts}>Listo</button>
</Sheet>

<Sheet open={histOpen} onclose={() => { histOpen = false; confirmClear = false; }} title="Tus F2L">
  {#if !f2l.history.length}
    <p class="hint">Aún no tienes tiempos. Termina un F2L y aparecerá aquí.</p>
  {:else}
    <ul class="hl">
      {#each f2l.history.slice(0, 100) as h (h.d)}
        <li>
          <span class="sw" style="background: var(--c-{h.c})"></span>
          <b class="num">{fmt(h.t)}</b>
          <span class="mv num">{pairsLabel(h.n)}{h.m ? `, ${h.m} giros` : ''}</span>
          <small>{when(h.d)}</small>
          <button onclick={() => f2l.removeRec(h.d)} aria-label="Borrar {fmt(h.t)}"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg></button>
        </li>
      {/each}
    </ul>
    <button class="danger" class:sure={confirmClear} onclick={() => { if (!confirmClear) confirmClear = true; else { f2l.clearAll(); confirmClear = false; } }}>{confirmClear ? 'Toca otra vez para borrar todo' : 'Borrar todos'}</button>
  {/if}
</Sheet>

<style>
  /* En pantallas que se desplazan, nada se encoge: lo que no cabe se ve al desplazar */
  .f2l > :global(*) { flex-shrink: 0; }
  .f2l { position: fixed; inset: 0; z-index: 40; background: var(--mat); display: flex; flex-direction: column; gap: 10px; padding: calc(var(--safe-t) + 6px) 14px calc(var(--safe-b) + 12px); overflow-y: auto; }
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
  .chips { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; }
  .chip { min-width: 38px; height: 38px; padding: 0 7px; border-radius: 9px; background: var(--panel-2); display: grid; place-items: center; font-weight: 750; font-size: 16px; }
  .chip.done { opacity: .3; }
  .chip.cur { background: var(--ink); color: var(--mat-deep); }
  .chip.halfc { box-shadow: inset 0 -4px 0 var(--ok); }
  .chip.fix { background: transparent; color: var(--c-L); font-size: 14px; }
  .big { font-size: 60px; line-height: 1; font-weight: 800; }
  .big.run { color: var(--ok); }
  .verdict { font-weight: 700; font-size: 15px; color: var(--c-L); white-space: pre; }
  .verdict.good { color: var(--ok); }
  h3 { font-size: 14px; color: var(--ink-2); font-weight: 650; margin-top: 6px; align-self: flex-start; }
  .acts { display: flex; gap: 8px; width: 100%; }
  .acts button { flex: 1; min-height: 48px; border-radius: var(--r-m); background: var(--panel); font-weight: 700; }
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
  .sws { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-top: 6px; }
  .swb { height: 40px; border-radius: 10px; }
  .swb.on { box-shadow: 0 0 0 3px var(--panel), 0 0 0 5.5px var(--ok); }
  .hint { color: var(--ink-2); font-size: 13px; margin: 8px 0 12px; line-height: 1.4; }
  .lv { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; background: var(--panel-2); border-radius: var(--r-m); padding: 4px; --glide-bg: var(--ink); }
  .lv button { min-height: 48px; border-radius: 10px; font-weight: 700; font-size: 13px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; color: var(--ink-2); }
  .lv button.on { color: var(--mat-deep); }
  .lv small { font-size: 11px; font-weight: 600; opacity: .8; }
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
  .colors.one { grid-template-columns: 1fr; }
  .prog { display: flex; gap: 6px; }
  .prog i { width: 30px; height: 8px; border-radius: 4px; background: var(--panel-2); transition: background .2s; }
  .prog i.on { background: var(--ok); }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); width: 100%; margin-top: 2px; }
  .stats div { display: flex; flex-direction: column; gap: 1px; }
  .stats b { font-size: 22px; font-weight: 800; }
  .stats small { color: var(--ink-2); font-size: 12px; }
  .rows { list-style: none; width: 100%; display: flex; flex-direction: column; gap: 6px; }
  .rows li { background: var(--panel-2); border-radius: var(--r-m); overflow: hidden; }
  .row1 { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 7px 10px 7px 12px; text-align: left; }
  .duo { display: grid; grid-template-columns: 13px 13px; height: 26px; border-radius: 6px; overflow: hidden; flex: none; }
  .nm { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .nm b { font-size: 15px; font-weight: 700; }
  .nm .seq { font-weight: 750; letter-spacing: .01em; word-spacing: .14em; }
  .nm small { color: var(--ink-2); font-size: 13px; line-height: 1.3; }
  .tm { font-size: 18px; font-weight: 750; }
  .tm.slow { color: var(--c-L); }
  .car { width: 18px; height: 18px; color: var(--ink-3); flex: none; transition: transform .2s; }
  .car.up { transform: rotate(180deg); }
  .how { padding: 2px 10px 12px; }
  .hold { color: var(--ink-2); font-size: 14px; margin-bottom: 8px; }
  .hold b { color: var(--ink); }
  .planb { width: 100%; display: flex; align-items: center; justify-content: space-between; min-height: 48px; padding: 0 10px 0 12px; margin-top: 2px; border-radius: var(--r-m); box-shadow: inset 0 0 0 1.5px var(--line); font-size: 15px; }
  .other { align-self: center; min-height: 44px; padding: 0 18px; color: var(--ink-2); font-weight: 650; font-size: 14px; }
  .tipline { color: var(--ink-2); font-size: 13px; text-align: center; line-height: 1.4; }
  /* Horizontal: el cubo y los botones a la izquierda, lo que toca hacer a la derecha */
  @media (orientation: landscape) and (max-height: 620px) {
    .f2l { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-auto-rows: min-content; align-content: start; column-gap: 14px; padding-left: calc(var(--safe-l) + 14px); padding-right: calc(var(--safe-r) + 14px); }
    .f2l > :global(*) { grid-column: 1; }
    .f2l > .panel { grid-column: 2; grid-row: 1 / span 9; align-self: start; min-height: calc(100dvh - var(--safe-t) - var(--safe-b) - 18px); }
    .live { height: calc(100dvh - var(--safe-t) - var(--safe-b) - 134px); min-height: 170px; }
  }
</style>
