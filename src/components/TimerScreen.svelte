<script lang="ts">
  import { onMount } from 'svelte';
  import ScrambleGuide from './ScrambleGuide.svelte';
  import CubeView from './CubeView.svelte';
  import MoveTicker from './MoveTicker.svelte';
  import { getView } from '../lib/view';
  import SessionSheet from './SessionSheet.svelte';
  import { puzzleName } from '../lib/puzzles';
  import ScrambleNet from './ScrambleNet.svelte';
  import { share } from '../lib/sharecard';
  import { liverec } from '../lib/liverec.svelte';
  import { comp } from '../lib/comp.svelte';
  import { turnsOf } from '../lib/resolve';
  import CompResult from './CompResult.svelte';
  let compOpen = $state(false);
  $effect(() => { if (comp.result) compOpen = true; });
  // Grabación en vivo: sigue la fase del cronómetro y se cierra con la resolución guardada.
  $effect(() => { liverec.sync(timer.phase, timer.smart); });
  let lastId = '';
  $effect(() => {
    const l = timer.last;
    if (l && l.id !== lastId) { lastId = l.id; if (l.smart) liverec.finished(l.id); }
  });
  import TypeTimeSheet from './TypeTimeSheet.svelte';
  let typeOpen = $state(false);
  const SPLIT_NAMES = ['la cruz', 'el F2L', 'la OLL'];
  let sessionsOpen = $state(false);
  let sessionName = $derived(db.sessions.find((x) => x.id === db.current)?.name ?? '');
  import { timer } from '../lib/timer.svelte';
  import { db } from '../lib/db.svelte';
  import { settings } from '../lib/settings.svelte';
  import { fmt, fmtSolve, averageOf } from '../lib/stats';

  let now = $state(performance.now());
  onMount(() => {
    let raf = 0;
    const tick = () => { now = performance.now(); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    timer.visible = true;
    return () => { timer.visible = false; cancelAnimationFrame(raf); };
  });

  let inspectLeft = $derived(15 - (now - timer.inspectAt) / 1000);

  let big = $derived.by(() => {
    switch (timer.phase) {
      case 'solving': return settings.v.hideTime ? '…' : fmt(now - timer.startAt, 1);
      case 'inspecting': return inspectLeft > 0 ? String(Math.ceil(inspectLeft)) : inspectLeft > -2 ? '+2' : 'DNF';
      case 'holding': case 'armed': return '0.00';
      default: return timer.last ? fmtSolve(timer.last) : '0.00';
    }
  });

  let tone = $derived(
    timer.phase === 'armed' ? 'go'
    : timer.phase === 'holding' ? 'hold'
    : timer.phase === 'inspecting' ? (inspectLeft <= 3 ? 'late' : 'inspect')
    : timer.phase === 'solving' ? 'solving' : 'rest'
  );

  let hint = $derived.by(() => {
    const p = timer.phase;
    if (timer.smart) {
      if (p === 'inspecting') return 'Inspección: el tiempo empieza con tu primer giro';
      if (p === 'ready') return 'Listo: el tiempo empieza con tu primer giro';
      if (p === 'solving') return 'Resolviendo';
      return '';
    }
    if (p === 'inspecting') return 'Mantén presionado y suelta para empezar';
    if (p === 'holding') return 'Sigue presionando…';
    if (p === 'armed') return 'Suelta para empezar';
    if (p === 'solving') return settings.v.splits && db.puzzle === '333' && timer.splits.length < 3 ? `Toca al terminar ${SPLIT_NAMES[timer.splits.length]}` : 'Toca para detener';
    return settings.v.inspection || comp.active ? 'Toca para empezar la inspección' : 'Mantén presionado y suelta para empezar';
  });

  let lastInfo = $derived.by(() => {
    const l = timer.last;
    if (!l?.moves?.length || l.penalty === 'dnf') return '';
    const n = turnsOf(l);
    return `${n} giros, ${(n / (l.time / 1000)).toFixed(1)} por segundo`;
  });

  let ao5 = $derived(averageOf(db.times, 5));
  let ao12 = $derived(averageOf(db.times, 12));
  let best = $derived(db.times.length ? Math.min(...db.times) : null);
  let showResult = $derived(timer.last && (timer.phase === 'scrambling' || timer.phase === 'loading') && timer.scrambleProgress === 0 && !timer.guide.fixes.length);
  // Durante la mezcla con el cubo conectado se ve el cubo con la flecha del siguiente giro.
  let showCube = $derived(timer.smart && timer.phase === 'scrambling' && !showResult);
  // Durante la inspección y la resolución: tiempo arriba, cubo en vivo y tus giros.
  let live = $derived(timer.smart && ['inspecting', 'ready', 'solving'].includes(timer.phase));
  $effect(() => {
    if (!showCube) return;
    const v = getView();
    v.resetSlice();
    v.setHint(timer.hintMove);
    return () => v.setHint(null);
  });

  let active = $derived(['inspecting', 'ready', 'solving', 'holding', 'armed'].includes(timer.phase));

  function down(e: PointerEvent) { if (!timer.smart) { e.preventDefault(); timer.press(); } }
  /** El botón aparece bajo el dedo al soltar: el mismo toque que arrancó no debe cancelar. */
  function cancelTap() {
    const since = performance.now() - Math.max(timer.inspectAt, timer.phase === 'solving' ? timer.startAt : 0);
    if (since > 400) timer.cancel();
  }
  function up() { if (!timer.smart) timer.release(); }
</script>

{#if liverec.recording}<span class="rec" aria-label="Grabando video"><i></i>REC</span>{/if}
<div class="screen" class:focus={active && timer.phase === 'solving'} class:live>
  {#if !live}
    <div class="pzrow" class:hide={active}>
      <button class="pzbtn" onclick={() => (sessionsOpen = true)}>
        <b>{puzzleName(db.puzzle)}</b>{#if sessionName && sessionName !== puzzleName(db.puzzle)}<span>{sessionName}</span>{/if}
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button class="pzbtn typeb" class:compon={comp.active} onclick={() => (comp.active ? comp.cancel() : comp.history.length && !comp.result ? (compOpen = true) : comp.start())} aria-label={comp.active ? 'Cancelar ronda oficial' : 'Ronda oficial'}>
        <svg viewBox="0 0 24 24" width="17" height="17"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
        {comp.active ? 'Cancelar' : 'Ronda'}
      </button>
      {#if !timer.smart}
        <button class="pzbtn typeb" onclick={() => (typeOpen = true)} aria-label="Escribir un tiempo">
          <svg viewBox="0 0 24 24" width="17" height="17"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
          Escribir
        </button>
      {/if}
    </div>
    {#if comp.active}<p class="compbar">Ronda oficial: intento {comp.attempt} de 5</p>{/if}
    <div class="top"><ScrambleGuide /></div>
    {#if !timer.smart && db.puzzle === '333' && settings.v.showNet && timer.scramble && !active}
      <div class="net"><ScrambleNet scramble={timer.scramble} size={11} /></div>
    {/if}
  {/if}

  <div
    class="pad"
    data-swipe="on"
    class:manual={!timer.smart}
    onpointerdown={down}
    onpointerup={up}
    onpointercancel={() => timer.abortPress()}
    role="button"
    tabindex="-1"
    aria-label="Cronómetro"
  >
    {#if showCube}
      <div class="cube3" onpointerdown={(e) => e.stopPropagation()} role="presentation"><CubeView controls /></div>
    {:else if live}
      <button class="big small display num" data-tone={tone} onclick={() => timer.stopNow()} aria-label="Detener">{big}</button>
      <p class="hint">{timer.phase === 'solving' ? 'Toca el tiempo si no se detiene solo' : hint}</p>
      <div class="cube3"><CubeView /></div>
      <div class="liveticker"><MoveTicker moves={timer.phase === 'solving' ? timer.liveMoves : []} /></div>
      <button class="cancel" onclick={() => timer.cancel()}>Cancelar intento</button>
    {:else}
      <div class="big display num" data-tone={tone}>{big}</div>
      <p class="hint">{hint || lastInfo}</p>
      {#if timer.phase === 'solving' && timer.splits.length && !settings.v.hideTime}
        <div class="splits num">
          {#each timer.splits as t, i}<span><i style="background: var(--ph-{['cross', 'f2l', 'oll'][i]})"></i>{fmt(t - (timer.splits[i - 1] ?? 0))}</span>{/each}
        </div>
      {/if}
    {/if}
    {#if showResult}
      <button class="next" onpointerdown={(e) => e.stopPropagation()} onclick={() => timer.dismiss()}>Siguiente mezcla</button>
      {#if timer.smart && settings.v.fourNext}<p class="four">O gira una capa 4 veces seguidas</p>{/if}
      <div class="pen" onpointerdown={(e) => e.stopPropagation()} role="group">
        <button class:on={timer.last?.penalty === '+2'} onclick={() => timer.penalize('+2')}>+2</button>
        <button class:on={timer.last?.penalty === 'dnf'} onclick={() => timer.penalize('dnf')}>DNF</button>
        <button onclick={() => timer.removeLast()}>Borrar</button>
        {#if liverec.has(timer.last?.id) || (liverec.recording && timer.last?.smart)}
          <button class="vid" disabled={liverec.recording || liverec.saving} onclick={() => liverec.save()}>
            {liverec.recording ? 'Grabando…' : liverec.saving ? 'Guardando…' : 'Video'}
          </button>
        {/if}
        <button class="shr" onclick={() => timer.last && share(timer.last)} aria-label="Compartir imagen">
          <svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
    {/if}
    {#if active && !live && timer.phase !== 'holding' && timer.phase !== 'armed'}
      <button class="cancel" onpointerdown={(e) => e.stopPropagation()} onclick={cancelTap}>Cancelar intento</button>
    {/if}
  </div>

  <div class="today" class:hide={active}>
    <span class="tbar"><i style="width: {Math.min(100, (db.todayCount / settings.v.dailyGoal) * 100)}%" class:done={db.todayCount >= settings.v.dailyGoal}></i></span>
    <span class="ttext num">Hoy {db.todayCount} de {settings.v.dailyGoal}{db.streak > 1 ? `, racha de ${db.streak} días` : ''}</span>
  </div>
  <div class="avgs">
    <div><span>Ao5</span><b class="num">{fmt(ao5)}</b></div>
    <div><span>Ao12</span><b class="num">{fmt(ao12)}</b></div>
    <div><span>Mejor</span><b class="num">{fmt(best)}</b></div>
  </div>
</div>
<SessionSheet open={sessionsOpen} onclose={() => (sessionsOpen = false)} />
<CompResult open={compOpen} onclose={() => { compOpen = false; comp.result = null; }} />
<TypeTimeSheet open={typeOpen} onclose={() => (typeOpen = false)} />

<style>
  .screen { height: 100%; display: flex; flex-direction: column; padding-top: 8px; }
  .pzrow { display: flex; justify-content: center; margin: -4px 0 8px; transition: opacity .2s; }
  .pzrow.hide { opacity: 0; pointer-events: none; }
  .pzbtn { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px 0 14px; border-radius: 999px; background: var(--panel); font-size: 14px; color: var(--ink-2); }
  .pzbtn b { color: var(--ink); font-weight: 700; }
  .compon { background: var(--c-D) !important; color: #1a1405 !important; }
  .compbar { text-align: center; font-weight: 700; font-size: 14px; color: var(--c-D); margin: 0 0 4px; }
  .pzrow { gap: 8px; }
  .typeb { padding: 0 14px 0 12px; }
  .net { display: flex; justify-content: center; margin: 4px 0 -4px; transition: opacity .2s; }
  .splits { display: flex; gap: 14px; color: var(--ink-2); font-size: 15px; }
  .splits span { display: inline-flex; align-items: center; gap: 6px; }
  .splits i { width: 8px; height: 8px; border-radius: 50%; }
  .four { order: 10; color: var(--ink-3); font-size: 13px; margin-top: -14px; }
  .top { transition: opacity .2s; }
  .focus .top, .focus .avgs { opacity: .12; }
  .live .avgs { display: none; }
  .live .pad { justify-content: flex-start; gap: 4px; padding-bottom: 10px; }
  .pad {
    flex: 1; min-height: 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
    touch-action: none;
  }
  .cube3 { width: 100%; flex: 1; min-height: 0; }
  .big.small { font-size: clamp(48px, 15vw, 72px); margin-top: 4px; }
  .liveticker { width: 100%; }
  .big {
    font-size: clamp(64px, 23vw, 110px);
    line-height: 1;
    color: var(--ink);
    transition: color .12s;
  }
  .big[data-tone='inspect'] { color: var(--warn); }
  .big[data-tone='late'] { color: var(--bad); }
  .big[data-tone='hold'] { color: var(--bad); }
  .big[data-tone='go'] { color: var(--ok); }
  .hint { color: var(--ink-2); font-size: 15px; min-height: 20px; text-align: center; padding: 0 24px; }
  .pen { display: flex; gap: 8px; margin-top: 6px; }
  .pen button {
    min-height: 44px; min-width: 64px; padding: 0 16px;
    border-radius: 999px; background: var(--panel); font-weight: 650; font-size: 15px;
  }
  .pen button.on { background: var(--bad); color: #fff; }
  .pen .shr { min-width: 48px; padding: 0; display: grid; place-items: center; }
  .pen .vid { background: var(--ink); color: var(--mat-deep); }
  .pen .vid:disabled { opacity: .6; }
  .next { order: 9; color: var(--ink-2); font-size: 14px; min-height: 44px; text-decoration: underline; text-underline-offset: 3px; }
  .cancel { color: var(--ink-3); font-size: 14px; min-height: 44px; margin-top: 4px; }
  .today { display: flex; align-items: center; gap: 10px; margin: 0 18px 8px; transition: opacity .2s; }
  .today.hide, .live .today { opacity: 0; pointer-events: none; }
  .tbar { flex: 1; height: 5px; border-radius: 3px; background: var(--panel); overflow: hidden; }
  .tbar i { display: block; height: 100%; background: var(--ph-cross); border-radius: 3px; transition: width .4s; }
  .tbar i.done { background: var(--ok); }
  .ttext { font-size: 12px; color: var(--ink-2); white-space: nowrap; }
  .avgs {
    display: grid; grid-template-columns: repeat(3, 1fr);
    margin: 0 16px 12px; background: var(--panel); border-radius: var(--r-m);
    transition: opacity .2s;
  }
  .avgs div { display: flex; flex-direction: column; align-items: center; padding: 12px 4px; gap: 2px; }
  .avgs div + div { border-left: 1px solid var(--line); }
  .avgs span { color: var(--ink-2); font-size: 13px; }
  .avgs b { font-size: 19px; font-weight: 700; }
  /* ----- Horizontal: mezcla a la izquierda, tiempo a la derecha; se puede tocar en toda la pantalla ----- */
  @media (orientation: landscape) and (max-height: 620px) {
    .screen {
      display: grid; padding: 0;
      grid-template-columns: minmax(0, 46%) minmax(0, 1fr);
      grid-template-rows: auto auto minmax(0, 1fr) auto auto;
    }
    .pad { grid-column: 1 / -1; grid-row: 1 / -1; padding: 0 0 70px 46%; }
    .pzrow, .top, .net { grid-column: 1; position: relative; z-index: 1; pointer-events: none; }
    .pzrow :global(button), .top :global(button) { pointer-events: auto; }
    .pzrow { grid-row: 1; margin: 0 0 6px; padding-left: 12px; justify-content: flex-start; }
    .top { grid-row: 2; padding-left: 4px; }
    .net { grid-row: 3; align-items: flex-start; margin: 6px 0 0; }
    .today { grid-column: 2; grid-row: 4; position: relative; z-index: 1; pointer-events: none; }
    .avgs { grid-column: 2; grid-row: 5; position: relative; z-index: 1; pointer-events: none; margin-bottom: calc(8px + var(--safe-b)); }
    .big { font-size: clamp(64px, 15vh + 40px, 120px); }
    .live .pad { justify-content: center; padding-bottom: 8px; }
    .live .net, .live .today { display: none; }
    .live .pad { padding-left: 0; padding-top: 0; flex-direction: row; flex-wrap: wrap; align-content: center; }
    .live .pad > :global(*) { flex-basis: 100%; }
    .live .pad .cube3 { flex: 0 0 44%; height: 100%; order: -1; }
    .live .pad .big.small, .live .pad .hint, .live .pad .liveticker, .live .pad .cancel { flex: 0 0 52%; text-align: center; }
  }
  .rec { position: absolute; top: 8px; right: 70px; z-index: 5; display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 750; color: var(--ink-2); pointer-events: none; }
  .rec i { width: 9px; height: 9px; border-radius: 50%; background: #e5484d; animation: recb 1.2s ease-in-out infinite; }
  @keyframes recb { 50% { opacity: .35; } }
</style>
