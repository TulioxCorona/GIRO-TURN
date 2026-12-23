<script lang="ts" module>
  import type { Analysis } from '../lib/cfop/analysis';
  /** Lo último que se analizó, para que al volver a Inicio aparezca al instante. */
  let lastRecent: Analysis[] | null = null;
</script>

<script lang="ts">
  import { idleEach } from '../lib/idle';
  import { db } from '../lib/db.svelte';
  import { cube } from '../lib/cube.svelte';
  import { settings } from '../lib/settings.svelte';
  import { fmt, eff, averageOf } from '../lib/stats';
  import { sectionsFor, loadStore } from '../lib/library';
  import { usable, tipsFor, MIN_SOLVES } from '../lib/coach';
  import TipCard from './TipCard.svelte';

  type Go = 'cubo' | 'timer' | 'stats' | 'algs';
  let { go, active }: { go: (t: Go) => void; active: boolean } = $props();

  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  // La meta del día como una cara del cubo: cada calcomanía es un noveno de la meta.
  const ORDER = ['U', 'R', 'F', 'D', 'L', 'B', 'R', 'F', 'D'];
  let goal = $derived(settings.v.dailyGoal);
  let done = $derived(db.todayCount);
  let lit = $derived(Math.min(9, Math.floor((done / goal) * 9)));
  let met = $derived(done >= goal);
  let left = $derived(Math.max(0, goal - done));

  let best = $derived.by(() => {
    let b: { t: number; date: number } | null = null;
    for (const s of db.solves) { const t = eff(s); if (t !== Infinity && (!b || t < b.t)) b = { t, date: s.date }; }
    return b;
  });
  let ao5 = $derived(averageOf(db.times, 5));
  let ao12 = $derived(averageOf(db.times, 12));
  const ago = (t: number) => {
    const d = Math.floor((Date.now() - t) / 86400000);
    return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
  };

  // Algoritmos: se vuelve a leer cada vez que entras a Inicio.
  let lib = $derived.by(() => {
    active;
    const st = loadStore();
    const secs = sectionsFor('333').filter((s) => s.id !== 'beg');
    const all = secs.flatMap((s) => s.cases);
    const known = all.filter((c) => st[c.id]?.s === 'known').length;
    const learning = all.filter((c) => st[c.id]?.s === 'learning').length;
    return { total: all.length, known, learning };
  });

  // Consejo del día: lo que más tiempo te haría ganar según tus últimas resoluciones
  // (se analiza de a poco para no trabar la pantalla; lo ya analizado se queda guardado)
  let recent = $state.raw<Analysis[] | null>(lastRecent);
  $effect(() => {
    const list = db.solves;
    if (!db.loaded) return;
    let left = 25;
    return idleEach([...list].reverse(), (s) => { if (usable([s], 1).length) left--; return left > 0; }, () => { recent = lastRecent = usable(list, 25); });
  });
  let tip = $derived(recent ? tipsFor(recent)[0] ?? null : null);

  let cubeLive = $derived(cube.status === 'connected' || cube.status === 'demo');
</script>

<div class="home">
  <p class="hello">{hello}</p>

  <section class="today">
    <div class="face" role="img" aria-label="Meta de hoy: {done} de {goal}">
      {#each ORDER as c, i}
        <span class="st" class:on={i < lit} style="--c: var(--c-{c}); --d: {i * 40}ms"></span>
      {/each}
    </div>
    <div class="ttext">
      <h1 class="display num">{done}<small>&nbsp;de {goal}</small></h1>
      <p>{met ? '¡Meta del día cumplida!' : done ? `Te faltan ${left} para la meta de hoy` : 'Aún no resuelves hoy'}</p>
      {#if db.streak > 0}
        <p class="streak num">
          <svg viewBox="0 0 24 24"><path d="M12 3c.5 3.5 4.5 5.5 4.5 10a4.5 4.5 0 0 1-9 0c0-2 1-3.5 2-4.5.2 1.6 1 2.5 2 2.5-1-3 0-6 .5-8z" /></svg>
          {db.streak === 1 ? '1 día seguido' : `${db.streak} días seguidos`}
        </p>
      {/if}
    </div>
  </section>

  <button class="go" onclick={() => go('timer')}>
    <svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M10 2.5h4" /></svg>
    Resolver
  </button>

  {#if tip}
    <div class="coach">
      <h2>Para bajar tu tiempo</h2>
      <TipCard {tip} />
    </div>
  {:else if recent && recent.length >= MIN_SOLVES}
    <p class="even">Tus fases están equilibradas: ninguna te está frenando más que las otras.</p>
  {:else if recent?.length}
    <p class="even">{MIN_SOLVES - recent.length === 1 ? 'Falta 1 resolución' : `Faltan ${MIN_SOLVES - recent.length} resoluciones`} para decirte en qué fase puedes bajar más.</p>
  {/if}

  <button class="card nums" onclick={() => go('stats')} aria-label="Ver tus tiempos">
    <div>
      <span>Mejor</span>
      <b class="num">{best ? fmt(best.t) : '—'}</b>
      <small>{best ? ago(best.date) : 'sin tiempos'}</small>
    </div>
    <div><span>Ao5</span><b class="num">{fmt(ao5)}</b></div>
    <div><span>Ao12</span><b class="num">{fmt(ao12)}</b></div>
  </button>

  <div class="pair">
    <button class="card mini" onclick={() => go('cubo')}>
      <span class="dot" class:live={cubeLive}></span>
      <b>{cubeLive ? cube.deviceName : 'Tu cubo'}</b>
      <small>{cube.status === 'connected' ? `Conectado${cube.battery != null ? `, ${cube.battery} %` : ''}` : cube.status === 'demo' ? 'Modo de prueba' : cube.saved ? 'Toca para conectar' : 'Conecta un GAN'}</small>
    </button>
    <button class="card mini" onclick={() => go('algs')}>
      <span class="bar"><i style="width: {(lib.known / lib.total) * 100}%"></i></span>
      <b class="num">{lib.known} de {lib.total}</b>
      <small>{lib.learning ? `${lib.learning} aprendiendo` : 'OLL y PLL aprendidos'}</small>
    </button>
  </div>
</div>

<style>
  .coach { display: flex; flex-direction: column; gap: 8px; }
  .coach h2 { font-size: 15px; font-weight: 700; padding-left: 2px; }
  .even { color: var(--ink-2); font-size: 14px; line-height: 1.4; padding: 0 2px; }
  .home { height: 100%; overflow-y: auto; padding: 4px 18px 24px; display: flex; flex-direction: column; gap: 14px; }
  .hello { color: var(--ink-2); font-size: 15px; padding-left: 2px; }

  .today { display: grid; grid-template-columns: auto 1fr; gap: 20px; align-items: center; padding: 6px 0 4px; }
  .face {
    display: grid; grid-template-columns: repeat(3, 34px); gap: 5px;
    padding: 7px; border-radius: 14px; background: #0d1217;
    transform: rotate(-4deg);
    box-shadow: 0 10px 24px rgba(0, 0, 0, .28);
  }
  .st { width: 34px; height: 34px; border-radius: 7px; background: var(--panel-2); transition: background .35s var(--d); }
  .st.on { background: var(--c); }
  .ttext { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  h1 { font-size: 46px; line-height: 1; }
  h1 small { font-size: 20px; color: var(--ink-2); font-weight: 650; }
  .ttext p { color: var(--ink-2); font-size: 14px; line-height: 1.35; }
  .streak { display: flex; align-items: center; gap: 5px; color: var(--c-L) !important; font-weight: 650; }
  .streak svg { width: 16px; height: 16px; fill: currentColor; }

  .go {
    min-height: 60px; border-radius: var(--r-m);
    background: var(--ok); color: #fff;
    display: flex; align-items: center; justify-content: center; gap: 10px;
    font-size: 18px; font-weight: 750; font-stretch: 112%;
    transition: transform .08s;
  }
  .go:active { transform: scale(.98); }
  .go svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; }

  .card { background: var(--panel); border-radius: var(--r-m); text-align: left; transition: background .15s; }
  .card:active { background: var(--panel-2); }
  .nums { display: grid; grid-template-columns: 1.3fr 1fr 1fr; padding: 4px 0; }
  .nums div { display: flex; flex-direction: column; gap: 2px; padding: 12px 14px; }
  .nums div + div { border-left: 1px solid var(--line); }
  .nums span { color: var(--ink-2); font-size: 13px; }
  .nums b { font-size: 22px; font-weight: 750; }
  .nums small { color: var(--ink-3); font-size: 12px; }

  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .mini { display: flex; flex-direction: column; gap: 4px; padding: 14px; min-height: 104px; justify-content: flex-end; min-width: 0; }
  .mini b { font-size: 16px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mini small { color: var(--ink-2); font-size: 13px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ink-3); margin-bottom: auto; }
  .dot.live { background: var(--ok); box-shadow: 0 0 0 4px rgba(24, 179, 90, .18); }
  .bar { height: 6px; border-radius: 3px; background: var(--panel-2); overflow: hidden; margin-bottom: auto; margin-top: 2px; }
  .bar i { display: block; height: 100%; background: var(--ph-oll); border-radius: 3px; }
  @media (orientation: landscape) and (max-height: 620px) {
    .home { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-auto-rows: min-content; column-gap: 22px; row-gap: 12px; align-content: center; }
    .hello { grid-column: 1; }
    .today { grid-column: 1; grid-row: 2; padding: 0; }
    .go { grid-column: 1; grid-row: 3; }
    .nums { grid-column: 2; grid-row: 1 / span 2; align-self: end; }
    .pair { grid-column: 2; grid-row: 3; }
    .mini { min-height: 80px; }
    .coach, .even { grid-column: 1 / -1; }
  }
</style>
