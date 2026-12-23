<script lang="ts">
  import { fly } from 'svelte/transition';
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  import { glide } from '../lib/glide';
  import { onMount } from 'svelte';
  import CubeView from './CubeView.svelte';
  import LibDiagram from './LibDiagram.svelte';
  import Sheet from './Sheet.svelte';
  import type { Trainer } from '../lib/pll/trainer.svelte';
  import { cube } from '../lib/cube.svelte';
  import { getView, currentView } from '../lib/view';
  import { Cube3D } from '../lib/cube3d';
  import { shown } from '../lib/notation';
  import { fmt } from '../lib/stats';
  import { settings } from '../lib/settings.svelte';
  import { sTap } from '../lib/sound';
  import ViewTurns from './ViewTurns.svelte';
  import PllTimes from './PllTimes.svelte';
  let timesOpen = $state(false);

  let { onclose, t }: { onclose: () => void; t: Trainer } = $props();

  let live = $derived(cube.status === 'connected' || cube.status === 'demo');
  let pickOpen = $state(false);
  let showAlts = $state(false);

  // Reloj en pantalla
  let now = $state(performance.now());
  onMount(() => {
    let raf = 0;
    const loop = () => { now = performance.now(); if (exFrames > 0) { exFrames--; drawEx(); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    if (!t.running) t.start();
    return () => { cancelAnimationFrame(raf); t.stop(); getView().setHint(null); };
  });

  // Flecha en el cubo en vivo mientras se arma el caso
  $effect(() => { getView().setHint(t.hint); });

  // ----- Cubo de ejemplo: cómo debe quedar el caso, con tus colores -----
  let exHost: HTMLDivElement;
  let ex: Cube3D | null = null;
  onMount(() => {
    ex = new Cube3D({ manual: true, preserve: true });
    ex.setFixedView(currentView());
    exHost.appendChild(ex.canvas);
    const ro = new ResizeObserver(() => requestAnimationFrame(() => { ex?.resize(); drawEx(); }));
    ro.observe(exHost);
    return () => { ro.disconnect(); ex?.dispose(); ex = null; };
  });
  let exFrames = 0;
  function turnEx(dir: 'h' | 'v', deg: number) { ex?.turnView(dir, deg); exFrames = 24; }
  // Arrastrar el cubo de ejemplo con el dedo
  let dragging = false, px = 0, py = 0;
  function exDown(e: PointerEvent) { dragging = true; px = e.clientX; py = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
  function exMove(e: PointerEvent) { if (!dragging || !ex) return; ex.dragBy(e.clientX - px, e.clientY - py); px = e.clientX; py = e.clientY; drawEx(); }
  function exReset() { if (!ex) return; ex.setFixedView(currentView()); drawEx(); }
  function drawEx() { ex?.renderPose(t.cubeCase(), [], undefined, undefined); }
  $effect(() => { t.caseId; t.store.fav; settings.v.top; settings.v.front; drawEx(); });

  let elapsed = $derived(t.phase === 'solving' ? now - t.t0 : t.lastTime ?? 0);
  let alg = $derived(t.algOf(t.caseId));
  let opts = $derived(t.optionsOf(t.caseId));
  let favIdx = $derived(t.algIndex(t.caseId));
  let best = $derived(t.bestOf(t.caseId));
  let avg = $derived(t.avgOf(t.caseId));

  const setMode = (m: 'single' | 'chain') => { if (t.mode !== m) { t.mode = m; sTap(); void t.prepare(); } };

  // ----- Elegir casos -----
  function quick(kind: 'all' | 'list' | 'none') {
    if (kind === 'all') t.setPicked([...t.ids]);
    else if (kind === 'none') t.setPicked([]);
    else t.setPicked(t.list.length ? [...t.list] : [...t.ids]);
    sTap();
  }
  function toggle(id: string) {
    t.setPicked(t.picked.includes(id) ? t.picked.filter((x) => x !== id) : [...t.picked, id]);
  }
  let pickLabel = $derived(t.focused ? `Recomendados (${t.picked.length})` : t.picked.length === t.ids.length ? `Los ${t.ids.length}`
    : t.list.length && t.picked.length === t.list.length && t.list.every((x) => t.picked.includes(x)) ? 'Mi lista'
    : `${t.picked.length} casos`);
  function closePicker() {
    pickOpen = false;
    if (!t.picked.length) t.setPicked([...t.ids]);
    if (!t.picked.includes(t.caseId)) t.next();
  }
</script>

<div class="trainer" in:fly|global={{ x: 60, duration: still ? 0 : 280, easing: (t) => 1 - Math.pow(1 - t, 3) }} out:fly|global={{ x: 60, duration: still ? 0 : 200 }}>
  <header>
    <button class="x" onclick={onclose} aria-label="Cerrar entrenador">
      <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
    <h2>{t.cfg.title}</h2>
    <div class="seg" role="group" aria-label="Modo" use:glide>
      <button class:on={t.mode === 'single'} onclick={() => setMode('single')}>Uno por uno</button>
      <button class:on={t.mode === 'chain'} onclick={() => setMode('chain')}>Seguidos</button>
    </div>
  </header>

  <div class="caseRow">
    <div class="cname">
      <b class="display">{t.cfg.label(t.caseId)}{#if t.cfg.sub(t.caseId)}<em>&nbsp;{t.cfg.sub(t.caseId)}</em>{/if}</b>
      <button class="tlink num" onclick={() => (timesOpen = true)}>{best != null ? `Mejor ${fmt(best)}` : 'Sin tiempos'}{avg != null ? `   Promedio ${fmt(avg)}` : ''}<span>Mis tiempos</span></button>
    </div>
    <button class="mark" class:on={t.inList(t.caseId)} onclick={() => { t.toggleList(t.caseId); sTap(); }} aria-pressed={t.inList(t.caseId)}>
      <svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z" /></svg>
      {t.inList(t.caseId) ? 'En mi lista' : 'A mi lista'}
    </button>
    <button class="pick" onclick={() => (pickOpen = true)}>
      {pickLabel}
      <svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg>
    </button>
  </div>

  <div class="cubes">
    <div class="livecube">
      {#if live}<CubeView /><div class="exturn"><ViewTurns compact onturn={(d, g) => getView().turnView(d, g)} /></div>{:else}<div class="nocube">Conecta tu cubo para que la app te guíe y se detenga sola. Sin cubo, toca la pantalla para medir.</div>{/if}
      <span class="lbl">Tu cubo</span>
    </div>
    <div class="example">
      <div class="exhost" bind:this={exHost} onpointerdown={exDown} onpointermove={exMove} onpointerup={() => (dragging = false)} onpointercancel={() => (dragging = false)} ondblclick={exReset} role="img" aria-label="Cubo de ejemplo; arrástralo para girarlo, doble toque para volver"></div>
      <div class="exturn"><ViewTurns compact onturn={turnEx} /></div>
      <span class="lbl">Así debe quedar</span>
      <div class="dia"><LibDiagram d={{ kind: t.cfg.kind, alg }} size={54} /></div>
    </div>
  </div>

  <section class="panel" class:tap={!live}>
    {#if t.phase === 'setup'}
      <p class="step">{t.recovering ? (t.mode === 'chain' && t.reps > 0 ? `Regresa a la repetición ${t.reps}` : 'Regresa al caso') : t.mode === 'chain' ? 'Primero, deja tu cubo resuelto' : 'Arma el caso en tu cubo'}</p>
      {#if t.computing}
        <p class="sub">Calculando los giros…</p>
      {:else if t.fixes.length}
        <div class="chips"><span class="chip fix">Deshaz</span>{#each t.fixes as f}<span class="chip cur">{shown(f)}</span>{/each}</div>
      {:else}
        <div class="chips">
          {#each t.setup as m, i}
            <span class="chip" class:done={i < t.setupAt} class:cur={i === t.setupAt} class:halfc={i === t.setupAt && t.half}>{shown(m)}</span>
          {/each}
        </div>
      {/if}
    {:else if t.phase === 'ready' || t.phase === 'solving'}
      {#if t.mode === 'chain'}
        <p class="step">Haz el algoritmo {t.repsNeeded} veces seguidas, sin giros de más</p>
        <div class="dots">{#each Array(t.repsNeeded) as _, i}<i class:on={i < t.reps}></i>{/each}</div>
      {:else}
        <p class="step">{t.phase === 'ready' ? (live ? 'Listo. El tiempo empieza con tu primer giro' : 'Toca para empezar') : (live ? 'Se detiene solo al resolverlo' : 'Toca al terminar')}</p>
      {/if}
      <div class="time display num" class:run={t.phase === 'solving'}>{fmt(elapsed)}</div>
      <p class="alg">{alg}</p>
      {#if t.phase === 'solving' && live}
        <button class="oops" class:hot={t.suspect} onclick={() => { t.recover(); sTap(); }}>
          {t.suspect ? '¿Te equivocaste? Regresar al caso' : 'Me equivoqué'}
        </button>
      {/if}
    {:else if t.phase === 'done'}
      <div class="time display num done">{fmt(t.lastTime ?? 0)}</div>
      {#if t.mode === 'chain' && t.repTimes.length}
        <p class="sub num">{t.repTimes.map((x) => fmt(x)).join('   ')}</p>
      {/if}
      {#if t.auf}<p class="sub">Para dejarlo resuelto falta {shown(t.auf)}</p>{/if}
      {#if t.inList(t.caseId)}
        <button class="known" onclick={() => { t.markKnown(t.caseId); sTap(); }}>Ya me lo sé, quitarlo de mi lista</button>
      {/if}
      <div class="acts">
        <button onclick={() => t.again()}>Otra vez</button>
        <button class="main" onclick={() => t.next()}>Siguiente</button>
      </div>
    {/if}
    {#if !live && (t.phase === 'ready' || t.phase === 'solving' || t.phase === 'done')}
      <button class="tapzone" onclick={() => t.tap()} aria-label={t.phase === 'solving' ? 'Detener' : 'Empezar'}></button>
    {/if}
  </section>

  <div class="algs">
    <button class="altbtn" onclick={() => (showAlts = !showAlts)} aria-expanded={showAlts}>
      Algoritmos para {t.cfg.label(t.caseId)} ({opts.length})
      <svg viewBox="0 0 24 24" class:up={showAlts}><path d="M7 10l5 5 5-5" /></svg>
    </button>
    {#if showAlts}
      <ul>
        {#each opts as a, i}
          <li>
            <button class:on={favIdx === i} onclick={() => t.setFav(t.caseId, i)} aria-pressed={favIdx === i}>
              <span class="radio"></span>
              <code>{a}</code>
              {#if favIdx === i}<small>El que uso</small>{/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    <button class="skip" onclick={() => t.skip()}>Saltar este caso</button>
  </div>
</div>

<PllTimes {t} open={timesOpen} onclose={() => (timesOpen = false)} />

<Sheet open={pickOpen} onclose={closePicker} title="Qué casos practicar">
  <div class="quick">
    <button onclick={() => quick('all')}>Todos</button>
    <button onclick={() => quick('list')} disabled={!t.list.length}>Mi lista ({t.list.length})</button>
    <button onclick={() => quick('none')}>Ninguno</button>
  </div>
  <p class="hint2">Toca un caso para practicarlo. El marcador lo agrega a tu lista para aprender.</p>
  <div class="grid">
    {#each t.ids as id}
      {@const b = t.bestOf(id, 'single')}
      <div class="tile" class:on={t.picked.includes(id)}>
        <button class="pickt" onclick={() => toggle(id)} aria-pressed={t.picked.includes(id)} aria-label="Practicar {id}">
          <LibDiagram d={{ kind: t.cfg.kind, alg: t.algOf(id) }} size={40} />
          <b>{id}</b>
          <small class="num">{b != null ? fmt(b) : '—'}</small>
        </button>
        <button class="bm" class:on={t.inList(id)} onclick={() => t.toggleList(id)} aria-pressed={t.inList(id)} aria-label="{id} en mi lista">
          <svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z" /></svg>
        </button>
      </div>
    {/each}
  </div>
  <label class="row">
    <span>Orden al azar</span>
    <input type="checkbox" checked={t.shuffle} onchange={(e) => (t.shuffle = e.currentTarget.checked)} />
  </label>
  <label class="row">
    <span>Pasar solo al siguiente caso</span>
    <input type="checkbox" checked={settings.v.pllAuto} onchange={(e) => { settings.v.pllAuto = e.currentTarget.checked; settings.save(); }} />
  </label>
  <button class="okbtn" onclick={closePicker}>Listo</button>
</Sheet>

<style>
  /* En pantallas que se desplazan, nada se encoge: lo que no cabe se ve al desplazar */
  .trainer > :global(*) { flex-shrink: 0; }
  .trainer {
    position: fixed; inset: 0; z-index: 40; background: var(--mat);
    display: flex; flex-direction: column; gap: 10px;
    padding: calc(var(--safe-t) + 6px) 14px calc(var(--safe-b) + 10px);
    overflow-y: auto;
  }
  header { display: grid; grid-template-columns: 44px 1fr; align-items: center; gap: 4px 6px; }
  .x { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; }
  .x svg, .pick svg, .altbtn svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  h2 { font-size: 19px; }
  .seg { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; background: var(--panel); border-radius: 999px; padding: 3px; }
  .seg button { min-height: 38px; border-radius: 999px; font-weight: 650; font-size: 14px; color: var(--ink-2); }
  .seg button.on { background: var(--ink); color: var(--mat-deep); }

  .caseRow { display: flex; align-items: center; gap: 8px; }
  .cname { flex: 1; }
  .cname { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .cname b { font-size: 28px; line-height: 1; }
  .cname em { font-style: normal; font-size: 16px; color: var(--ink-2); font-weight: 650; }
  .tlink { color: var(--ink-2); font-size: 13px; white-space: pre; text-align: left; min-height: 30px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .tlink span { color: var(--ink); font-weight: 650; text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; }
  .pick { display: flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 10px 0 14px; border-radius: 999px; background: var(--panel); font-weight: 650; font-size: 14px; }
  .pick svg { width: 18px; height: 18px; }

  .cubes { display: grid; grid-template-columns: 1.35fr 1fr; gap: 10px; min-height: 210px; }
  .livecube, .example { position: relative; background: var(--panel); border-radius: var(--r-m); overflow: hidden; min-height: 210px; }
  .livecube :global(canvas), .exhost :global(canvas) { width: 100%; height: 100%; display: block; }
  .exhost { position: absolute; inset: 0 0 26px 0; touch-action: none; }
  .exturn { position: absolute; left: 4px; right: 4px; bottom: 5px; z-index: 1; display: flex; justify-content: center; }
  .lbl { position: absolute; left: 10px; top: 8px; font-size: 12px; font-weight: 650; color: var(--ink-2); pointer-events: none; }
  .dia { position: absolute; right: 6px; top: 26px; opacity: .95; pointer-events: none; }
  .nocube { padding: 34px 14px 14px; color: var(--ink-2); font-size: 13px; line-height: 1.4; }

  .panel { position: relative; background: var(--panel); border-radius: var(--r-m); padding: 14px; min-height: 150px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
  .step { font-weight: 650; font-size: 15px; }
  .sub { color: var(--ink-2); font-size: 14px; }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; }
  .chip { min-width: 38px; height: 38px; padding: 0 7px; border-radius: 9px; background: var(--panel-2); display: grid; place-items: center; font-weight: 750; font-size: 16px; }
  .chip.done { opacity: .3; }
  .chip.cur { background: var(--ink); color: var(--mat-deep); }
  .chip.halfc { box-shadow: inset 0 -4px 0 var(--ok); }
  .chip.fix { background: transparent; color: var(--c-L); font-size: 14px; }
  .time { font-size: 64px; line-height: 1; }
  .time.run { color: var(--ok); }
  .alg { font-size: 18px; font-weight: 650; line-height: 1.5; word-spacing: 3px; }
  .dots { display: flex; gap: 8px; }
  .dots i { width: 14px; height: 14px; border-radius: 50%; background: var(--panel-2); }
  .dots i.on { background: var(--ok); }
  .acts { display: flex; gap: 8px; width: 100%; margin-top: 4px; }
  .acts button { flex: 1; min-height: 48px; border-radius: var(--r-m); background: var(--panel-2); font-weight: 700; }
  .acts .main { background: var(--ok); color: #fff; }
  .oops { min-height: 40px; padding: 0 16px; border-radius: 999px; background: var(--panel-2); font-size: 14px; font-weight: 650; color: var(--ink-2); }
  .oops.hot { background: var(--c-L); color: #fff; }
  .tapzone { position: absolute; inset: 0; background: transparent; }
  .panel.tap .acts, .panel.tap .known { position: relative; z-index: 1; }

  .algs { display: flex; flex-direction: column; gap: 6px; }
  .altbtn { display: flex; align-items: center; justify-content: space-between; min-height: 44px; padding: 0 12px; border-radius: var(--r-m); background: var(--panel); font-weight: 650; font-size: 14px; }
  .altbtn svg.up { transform: rotate(180deg); }
  ul { list-style: none; display: flex; flex-direction: column; gap: 4px; }
  li button { width: 100%; display: grid; grid-template-columns: 20px 1fr; align-items: center; gap: 4px 10px; text-align: left; padding: 10px 12px; border-radius: var(--r-m); background: var(--panel); }
  li button.on { box-shadow: inset 0 0 0 2px var(--ok); }
  .radio { width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 2px var(--ink-3); }
  li button.on .radio { box-shadow: inset 0 0 0 5px var(--ok); }
  code { font-family: inherit; font-size: 14px; line-height: 1.45; word-spacing: 2px; }
  li small { grid-column: 2; color: var(--ok); font-size: 12px; font-weight: 650; }
  .skip { align-self: center; min-height: 40px; padding: 0 14px; color: var(--ink-2); font-size: 14px; }

  .quick { display: flex; gap: 6px; margin-bottom: 10px; }
  .quick button { flex: 1; min-height: 38px; border-radius: 999px; background: var(--panel-2); font-size: 13px; font-weight: 650; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .tile { position: relative; border-radius: var(--r-m); background: var(--panel-2); }
  .tile.on { box-shadow: inset 0 0 0 2px var(--ok); }
  .pickt { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 8px 4px; opacity: .45; }
  .tile.on .pickt { opacity: 1; }
  .bm { position: absolute; top: 0; right: 0; width: 30px; height: 30px; display: grid; place-items: center; color: var(--ink-3); }
  .bm svg, .mark svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
  .bm.on { color: var(--c-D); }
  .bm.on svg, .mark.on svg { fill: currentColor; }
  .hint2 { color: var(--ink-2); font-size: 13px; margin-bottom: 10px; }
  .quick button:disabled { opacity: .4; }
  .mark { display: flex; align-items: center; gap: 5px; min-height: 40px; padding: 0 12px; border-radius: 999px; background: var(--panel); font-size: 13px; font-weight: 650; color: var(--ink-2); white-space: nowrap; }
  .mark.on { color: var(--c-D); }
  .known { min-height: 40px; padding: 0 14px; border-radius: 999px; background: var(--panel-2); font-size: 13px; font-weight: 650; color: var(--ok); }
  .grid b { font-size: 14px; }
  .grid small { font-size: 11px; color: var(--ink-2); }
  .row { display: flex; align-items: center; justify-content: space-between; padding: 12px 2px 0; font-size: 15px; }
  .row input { width: 22px; height: 22px; accent-color: var(--ok); }
  .okbtn { width: 100%; min-height: 50px; margin-top: 14px; border-radius: var(--r-m); background: var(--ink); color: var(--mat-deep); font-weight: 700; }

  @media (orientation: landscape) and (max-height: 620px) {
    .trainer { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-auto-rows: min-content; align-content: start; padding-left: calc(var(--safe-l) + 14px); padding-right: calc(var(--safe-r) + 14px); }
    header, .caseRow { grid-column: 1; }
    .cubes { grid-column: 1; grid-row: 3 / span 2; }
    .panel { grid-column: 2; grid-row: 1 / span 3; }
    .algs { grid-column: 2; }
  }
</style>
