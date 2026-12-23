<script lang="ts">
  import { turnsOf } from '../lib/resolve';
  import { intent } from '../lib/intent.svelte';
  import { glide } from '../lib/glide';
  import TimesChart from './TimesChart.svelte';
  import SolveSheet from './SolveSheet.svelte';
  import SessionSheet from './SessionSheet.svelte';
  import PhasesView from './PhasesView.svelte';
  import ProgressView from './ProgressView.svelte';
  import { sTab } from '../lib/sound';

  type View = 'resumen' | 'fases' | 'progreso';
  const VIEWS: { id: View; t: string }[] = [{ id: 'resumen', t: 'Resumen' }, { id: 'fases', t: 'Fases' }, { id: 'progreso', t: 'Progreso' }];
  let view = $state<View>('resumen');
  function go(v: View) { if (v !== view) sTab(); view = v; }
  $effect(() => { if (intent.pending?.tool === 'phases') { intent.take(); view = 'fases'; } });
  import { db } from '../lib/db.svelte';
  import { fmt, fmtSolve, averageOf, bestAverage, mean, eff, type Solve } from '../lib/stats';

  let open = $state<Solve | null>(null);
  let sessionsOpen = $state(false);

  let t = $derived(db.times);
  let best = $derived(t.length ? Math.min(...t) : null);
  let cells = $derived([
    { k: 'Ao5', now: averageOf(t, 5), best: bestAverage(t, 5) },
    { k: 'Ao12', now: averageOf(t, 12), best: bestAverage(t, 12) },
    { k: 'Ao100', now: averageOf(t, 100), best: bestAverage(t, 100) },
  ]);
  let session = $derived(db.sessions.find((s) => s.id === db.current));
  let list = $derived([...db.solves].reverse());
  const dayFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });
  const day = (d: number) => dayFmt.format(d);
  // La lista se pinta por partes: con cientos de tiempos, hacerlo de golpe trababa el cambio de pestaña
  let show = $state(30);
  $effect(() => { db.current; show = 30; });
  function more(el: HTMLElement) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) show += 40; }, { rootMargin: '900px' });
    io.observe(el);
    return { destroy: () => io.disconnect() };
  }
</script>

<div class="screen">
  <button class="session" onclick={() => (sessionsOpen = true)}>
    <span class="display">{session?.name ?? 'Sesión'}</span>
    <svg viewBox="0 0 24 24" width="20" height="20"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </button>

  <div class="views" role="tablist" use:glide={{ kind: 'line' }}>
    {#each VIEWS as v}
      <button role="tab" aria-selected={view === v.id} class:on={view === v.id} onclick={() => go(v.id)}>{v.t}</button>
    {/each}
  </div>

  {#if view === 'fases'}
    <PhasesView onopen={(id) => (open = db.solves.find((x) => x.id === id) ?? null)} />
  {:else if view === 'progreso'}
    <ProgressView />
  {:else if !t.length}
    <div class="empty">
      <p>Aún no hay tiempos en esta sesión.</p>
      <p class="sub">Haz una resolución en la pestaña Cronómetro y aparecerá aquí con sus promedios.</p>
    </div>
  {:else}
    <div class="hero">
      <div>
        <span>Mejor tiempo</span>
        <b class="display num">{fmt(best)}</b>
      </div>
      <div>
        <span>Media de {t.length}</span>
        <b class="display num">{fmt(mean(t))}</b>
      </div>
    </div>

    <table class="avgs">
      <thead><tr><th></th><th>Actual</th><th>Mejor</th></tr></thead>
      <tbody>
        {#each cells as c}
          <tr><th>{c.k}</th><td class="num">{fmt(c.now)}</td><td class="num">{fmt(c.best)}</td></tr>
        {/each}
      </tbody>
    </table>

    <div class="chart"><TimesChart times={t} /></div>

    <ol class="list">
      {#each list.slice(0, show) as s, i (s.id)}
        <li>
          <button onclick={() => (open = s)}>
            <span class="n num">{list.length - i}</span>
            <span class="tm num" class:pb={eff(s) === best}>{fmtSolve(s)}</span>
            <span class="meta">{s.moves?.length ? turnsOf(s) + ' giros' : ''}</span>
            <span class="d">{day(s.date)}</span>
          </button>
        </li>
      {/each}
    </ol>
    {#if show < list.length}{#key show}<div class="more" use:more></div>{/key}{/if}
  {/if}
</div>

<SolveSheet solve={open} onclose={() => (open = null)} />
<SessionSheet open={sessionsOpen} onclose={() => (sessionsOpen = false)} />

<style>
  .screen { height: 100%; overflow-y: auto; padding: 4px 16px 24px; }
  .views { display: flex; gap: 4px; border-bottom: 1px solid var(--line); margin: 0 -16px 14px; padding: 0 12px; }
  .views button { flex: 1; min-height: 44px; font-size: 14px; font-weight: 650; color: var(--ink-3); border-bottom: 2.5px solid transparent; margin-bottom: -1px; }
  .views button.on { color: var(--ink); border-bottom-color: var(--ink); }
  .session { display: inline-flex; align-items: center; gap: 6px; min-height: 48px; padding: 0 6px; font-size: 22px; color: var(--ink); }
  .empty { padding: 48px 8px; }
  .empty p { font-size: 18px; font-weight: 650; }
  .empty .sub { font-size: 15px; font-weight: 400; color: var(--ink-2); margin-top: 8px; line-height: 1.45; max-width: 34ch; }
  .hero { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 8px 0; }
  .hero div { background: var(--panel); border-radius: var(--r-m); padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; }
  .hero span { color: var(--ink-2); font-size: 13px; }
  .hero b { font-size: 32px; }
  .avgs { width: 100%; border-collapse: collapse; background: var(--panel); border-radius: var(--r-m); overflow: hidden; margin-bottom: 8px; }
  .avgs th, .avgs td { padding: 11px 16px; text-align: right; font-size: 16px; }
  .avgs thead th { color: var(--ink-2); font-size: 13px; font-weight: 500; padding-bottom: 2px; }
  .avgs tbody th { text-align: left; color: var(--ink-2); font-weight: 600; }
  .avgs td { font-weight: 650; }
  .avgs tbody tr + tr { border-top: 1px solid var(--line); }
  .chart { background: var(--panel); border-radius: var(--r-m); padding: 12px 12px 8px; margin-bottom: 16px; }
  .list { list-style: none; }
  .more { height: 52px; }
  .list button {
    width: 100%; min-height: 52px; display: grid; grid-template-columns: 44px 1fr auto auto; align-items: center; gap: 10px;
    text-align: left; border-bottom: 1px solid var(--line); padding: 0 4px;
  }
  .list button:active { background: var(--panel); }
  .n { color: var(--ink-3); font-size: 13px; }
  .tm { font-size: 18px; font-weight: 700; }
  .tm.pb { color: var(--ok); }
  .meta { color: var(--ink-2); font-size: 13px; }
  .d { color: var(--ink-3); font-size: 13px; min-width: 48px; text-align: right; }
</style>
