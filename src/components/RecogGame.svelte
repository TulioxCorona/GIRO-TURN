<script lang="ts">
  import { fly } from 'svelte/transition';
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  import { glide } from '../lib/glide';
  import { onMount } from 'svelte';
  import { Cube3D } from '../lib/cube3d';
  import { currentView } from '../lib/view';
  import { applyMove, parseMove } from '../lib/cube-state';
  import LibDiagram from './LibDiagram.svelte';
  import type { Trainer } from '../lib/pll/trainer.svelte';
  import { toCubeFace } from '../lib/notation';
  import { fmt } from '../lib/stats';
  import { sTap, sSolved, sRecord } from '../lib/sound';

  /**
   * Reconocer casos: el caso aparece en 3D desde un ángulo al azar y eliges cuál es, contra reloj.
   * No necesita el cubo.
   */
  let { t, onclose }: { t: Trainer; onclose: () => void } = $props();

  // ----- Estadística por caso -----
  type St = Record<string, { ok: number; n: number; ms: number }>;
  const KEY = `giro.recog.${t.cfg.kind}`;
  let stats = $state<St>((() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify($state.snapshot(stats))); } catch { /* sin espacio */ } };

  // ----- Ronda -----
  const ROUND = 10;
  let pool = $state<'all' | 'list'>(t.list.length ? 'list' : 'all');
  let phase = $state<'intro' | 'ask' | 'answered' | 'end'>('intro');
  let q = $state(0);
  let caseId = $state('');
  let choices = $state<string[]>([]);
  let picked = $state<string | null>(null);
  let t0 = 0;
  let took = $state(0);
  let results = $state<{ id: string; ok: boolean; ms: number; said: string }[]>([]);

  let ids = $derived(pool === 'list' && t.list.length >= 2 ? t.list : t.ids);
  const name = (id: string) => t.cfg.label(id) + (t.cfg.sub(id) ? ` (${t.cfg.sub(id)})` : '');

  function shuffle<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

  function begin() { results = []; q = 0; sTap(); nextQ(); }

  function nextQ() {
    if (q >= ROUND) { phase = 'end'; finishRound(); return; }
    // Se pregunta más lo que más fallas: los casos con menos aciertos salen con más frecuencia
    const weight = (id: string) => { const s = stats[id]; return s ? 1 + 3 * (1 - s.ok / Math.max(1, s.n)) : 2; };
    const total = ids.reduce((a, id) => a + weight(id), 0);
    let r = Math.random() * total, id = ids[0];
    for (const x of ids) { r -= weight(x); if (r <= 0) { id = x; break; } }
    if (id === caseId && ids.length > 1) id = ids[(ids.indexOf(id) + 1) % ids.length];
    caseId = id;
    const others = shuffle(t.ids.filter((x) => x !== id)).slice(0, 3);
    choices = shuffle([id, ...others]);
    picked = null;
    // Ángulo al azar: el caso girado con un U (así se ve desde otro lado, como al resolver)
    const auf = ['', 'U', 'U2', "U'"][Math.floor(Math.random() * 4)];
    let st = t.cubeCase(id);
    if (auf) { const m = parseMove(toCubeFace('U') + auf.slice(1))!; st = applyMove(st, m); }
    shownState = st;
    draw();
    phase = 'ask';
    t0 = performance.now();
  }

  function answer(id: string) {
    if (phase !== 'ask') return;
    took = performance.now() - t0;
    picked = id;
    const ok = id === caseId;
    results = [...results, { id: caseId, ok, ms: took, said: id }];
    const s = stats[caseId] ?? { ok: 0, n: 0, ms: 0 };
    stats = { ...stats, [caseId]: { ok: s.ok + (ok ? 1 : 0), n: s.n + 1, ms: ok ? (s.ms ? s.ms * 0.7 + took * 0.3 : took) : s.ms } };
    save();
    phase = 'answered';
    q++;
    if (ok) setTimeout(() => { if (phase === 'answered' && picked === id) nextQ(); }, 650);
  }

  let bestRound = $state(Number(localStorage.getItem(KEY + '.best') || 0));
  let newBest = $state(false);
  function finishRound() {
    // Puntos: 100 por acierto y hasta 100 más si lo reconoces rápido (en menos de 3 s)
    const score = Math.round(results.filter((r) => r.ok).reduce((a, r) => a + 100 + Math.max(0, 3000 - r.ms) / 30, 0));
    newBest = score > bestRound;
    if (newBest) { bestRound = score; localStorage.setItem(KEY + '.best', String(score)); sRecord(); } else sSolved();
    lastScore = score;
  }
  let lastScore = $state(0);

  let weakest = $derived(Object.entries(stats).filter(([id, s]) => s.n >= 2 && t.ids.includes(id))
    .map(([id, s]) => ({ id, rate: s.ok / s.n, ms: s.ms })).sort((a, b) => a.rate - b.rate || b.ms - a.ms).slice(0, 5));

  // ----- Cubo 3D -----
  let host: HTMLDivElement;
  let view: Cube3D | null = null;
  let shownState = '';
  function draw() { if (view && shownState) view.renderPose(shownState, [], undefined, undefined); }
  onMount(() => {
    view = new Cube3D({ manual: true, preserve: true });
    view.setFixedView(currentView());
    host.appendChild(view.canvas);
    const ro = new ResizeObserver(() => requestAnimationFrame(() => { view?.resize(); draw(); }));
    ro.observe(host);
    return () => { ro.disconnect(); view?.dispose(); view = null; };
  });

  let okCount = $derived(results.filter((r) => r.ok).length);
  let avgOk = $derived((() => { const r = results.filter((x) => x.ok); return r.length ? r.reduce((a, x) => a + x.ms, 0) / r.length : 0; })());
</script>

<div class="game" in:fly|global={{ x: 60, duration: still ? 0 : 280, easing: (t) => 1 - Math.pow(1 - t, 3) }} out:fly|global={{ x: 60, duration: still ? 0 : 200 }}>
  <header>
    <button class="x" onclick={onclose} aria-label="Cerrar">
      <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
    <h2>Reconocer {t.cfg.kind === 'pll' ? 'PLL' : 'OLL'}</h2>
    {#if phase === 'ask' || phase === 'answered'}<span class="prog num">{Math.min(q + (phase === 'ask' ? 1 : 0), ROUND)} de {ROUND}</span>{/if}
  </header>

  <div class="stage" class:hide={phase === 'intro' || phase === 'end'}>
    <div class="host" bind:this={host}></div>
    {#if phase === 'answered'}<span class="took num">{fmt(took)}</span>{/if}
  </div>

  {#if phase === 'intro'}
    <section class="intro">
      <p>Verás un caso en 3D desde un lado al azar. Elige cuál es lo más rápido que puedas. Son {ROUND} por ronda, y los que más fallas salen más seguido.</p>
      <div class="seg" role="group" aria-label="Qué casos" use:glide>
        <button class:on={pool === 'all'} onclick={() => (pool = 'all')}>Todos ({t.ids.length})</button>
        <button class:on={pool === 'list'} disabled={t.list.length < 2} onclick={() => (pool = 'list')}>Mi lista ({t.list.length})</button>
      </div>
      <button class="go" onclick={begin}>Empezar</button>
      {#if bestRound}<p class="sub num">Tu mejor ronda: {bestRound} puntos</p>{/if}
      {#if weakest.length}
        <h3>Los que más te cuestan</h3>
        <ul class="weak">
          {#each weakest as w}
            <li><LibDiagram d={{ kind: t.cfg.kind, alg: t.algOf(w.id) }} size={36} /><b>{name(w.id)}</b><span class="num">{Math.round(w.rate * 100)} %</span></li>
          {/each}
        </ul>
      {/if}
    </section>
  {:else if phase === 'end'}
    <section class="intro">
      <div class="score display num">{okCount} de {ROUND}</div>
      <p class="sub num">{okCount ? `En ${fmt(avgOk)} en promedio por caso acertado` : 'Sigue practicando'}{newBest ? '. ¡Nueva mejor ronda!' : ''}</p>
      {#if results.some((r) => !r.ok)}
        <h3>Para repasar</h3>
        <ul class="weak">
          {#each results.filter((r) => !r.ok) as r}
            <li><LibDiagram d={{ kind: t.cfg.kind, alg: t.algOf(r.id) }} size={36} /><b>{name(r.id)}</b><span class="said">dijiste {t.cfg.label(r.said)}</span></li>
          {/each}
        </ul>
      {/if}
      <button class="go" onclick={begin}>Otra ronda</button>
    </section>
  {:else}
    <div class="choices" class:oll={t.cfg.kind === 'oll'}>
      {#each choices as c}
        <button
          class:right={phase === 'answered' && c === caseId}
          class:wrong={phase === 'answered' && c === picked && c !== caseId}
          disabled={phase === 'answered'}
          onclick={() => answer(c)}
        >{name(c)}</button>
      {/each}
    </div>
    {#if phase === 'answered' && picked !== caseId}
      <div class="miss">
        <LibDiagram d={{ kind: t.cfg.kind, alg: t.algOf(caseId) }} size={52} />
        <div><b>Era {name(caseId)}</b><small>{t.algOf(caseId)}</small></div>
      </div>
      <button class="go" onclick={nextQ}>Siguiente</button>
    {/if}
  {/if}
</div>

<style>
  /* En pantallas que se desplazan, nada se encoge: lo que no cabe se ve al desplazar */
  .game > :global(*) { flex-shrink: 0; }
  .game { position: fixed; inset: 0; z-index: 40; background: var(--mat); display: flex; flex-direction: column; gap: 12px; padding: calc(var(--safe-t) + 6px) 16px calc(var(--safe-b) + 14px); overflow-y: auto; }
  header { display: grid; grid-template-columns: 44px 1fr auto; align-items: center; gap: 6px; }
  .x { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; }
  .x svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  h2 { font-size: 19px; }
  .prog { color: var(--ink-2); font-size: 14px; font-weight: 650; }
  .stage { position: relative; height: 300px; background: var(--panel); border-radius: var(--r-m); overflow: hidden; flex: none; }
  .stage.hide { height: 0; opacity: 0; }
  .host { position: absolute; inset: 0; }
  .host :global(canvas) { width: 100%; height: 100%; display: block; }
  .took { position: absolute; right: 12px; top: 10px; font-weight: 700; color: var(--ink-2); }
  .choices { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .choices button { min-height: 58px; padding: 6px 10px; border-radius: var(--r-m); background: var(--panel); font-weight: 700; font-size: 16px; line-height: 1.2; }
  .choices.oll button { font-size: 14px; }
  .choices button:active { background: var(--panel-2); }
  .choices button.right { background: var(--ok); color: #fff; }
  .choices button.wrong { background: var(--bad); color: #fff; }
  .choices button:disabled:not(.right):not(.wrong) { opacity: .45; }
  .miss { display: flex; gap: 12px; align-items: center; background: var(--panel); border-radius: var(--r-m); padding: 10px 12px; }
  .miss div { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .miss small { color: var(--ink-2); font-size: 13px; line-height: 1.4; }
  .intro { display: flex; flex-direction: column; gap: 12px; }
  .intro > p { color: var(--ink-2); font-size: 15px; line-height: 1.45; }
  .seg { display: grid; grid-template-columns: 1fr 1fr; background: var(--panel); border-radius: 999px; padding: 3px; }
  .seg button { min-height: 40px; border-radius: 999px; font-weight: 650; font-size: 14px; color: var(--ink-2); }
  .seg button.on { background: var(--ink); color: var(--mat-deep); }
  .seg button:disabled { opacity: .4; }
  .go { min-height: 54px; border-radius: var(--r-m); background: var(--ok); color: #fff; font-weight: 750; font-size: 17px; }
  .sub { color: var(--ink-2); font-size: 14px; text-align: center; }
  h3 { font-size: 15px; margin-top: 6px; }
  .weak { list-style: none; display: flex; flex-direction: column; gap: 5px; }
  .weak li { display: grid; grid-template-columns: 36px 1fr auto; gap: 10px; align-items: center; background: var(--panel); border-radius: var(--r-m); padding: 8px 12px; }
  .weak b { font-size: 14px; }
  .weak span { color: var(--ink-2); font-size: 13px; }
  .said { color: var(--bad) !important; }
  .score { font-size: 56px; text-align: center; line-height: 1; margin-top: 10px; }
</style>
