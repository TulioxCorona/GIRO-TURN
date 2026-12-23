<script lang="ts">
  import { onMount } from 'svelte';
  import { db, dayKey } from '../lib/db.svelte';
  import { settings } from '../lib/settings.svelte';
  import { eff, fmt, averageOf, type Solve } from '../lib/stats';

  let all = $state.raw<Solve[]>([]);
  let loaded = $state(false);
  // Se recarga cuando cambian los tiempos (nueva resolución, borrar, otra sesión)
  $effect(() => {
    db.solves.length; db.sessions.length;
    db.loadAll().then((x) => { all = x; loaded = true; });
  });

  const goal = $derived(settings.v.dailyGoal);
  const today = $derived(db.todayCount);
  const pct = $derived(Math.min(1, today / goal));

  // Mejor racha histórica
  let bestStreak = $derived.by(() => {
    const days = Object.keys(db.days).filter((k) => db.days[k] > 0).sort();
    let best = 0, run = 0, prev: Date | null = null;
    for (const k of days) {
      const d = new Date(k + 'T12:00:00');
      run = prev && Math.round((d.getTime() - prev.getTime()) / 864e5) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    }
    return best;
  });

  // Por día (últimos 30 días con datos)
  let daily = $derived.by(() => {
    const map = new Map<string, number[]>();
    for (const s of all) {
      const k = dayKey(s.date);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(eff(s));
    }
    return [...map].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-30).map(([k, ts]) => {
      const ok = ts.filter((t) => t !== Infinity);
      return { k, n: ts.length, mean: ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null };
    });
  });

  // Últimos 14 días seguidos (también los días sin práctica)
  let last14 = $derived.by(() => {
    const out: { k: string; n: number; label: string }[] = [];
    const d = new Date();
    d.setDate(d.getDate() - 13);
    for (let i = 0; i < 14; i++) {
      const k = dayKey(d.getTime());
      out.push({ k, n: db.days[k] ?? 0, label: d.toLocaleDateString('es-MX', { weekday: 'narrow' }) });
      d.setDate(d.getDate() + 1);
    }
    return out;
  });
  let maxN = $derived(Math.max(goal, ...last14.map((x) => x.n)));

  // Récords en todas las sesiones, con su fecha
  let records = $derived.by(() => {
    const times = all.map(eff);
    const rec = (n: number) => {
      let best: number | null = null, at = 0;
      for (let i = n; i <= times.length; i++) {
        const a = n === 1 ? times[i - 1] : averageOf(times.slice(i - n, i), n);
        if (a != null && a !== Infinity && (best == null || a < best)) { best = a; at = all[i - 1].date; }
      }
      return { best, at };
    };
    return [{ k: 'Mejor tiempo', n: 1 }, { k: 'Ao5', n: 5 }, { k: 'Ao12', n: 12 }, { k: 'Ao100', n: 100 }].map((r) => ({ ...r, ...rec(r.n) }));
  });

  // Gráfica de promedio diario
  const W = 340, H = 140, PL = 40, PR = 10, PT = 10, PB = 20;
  let pts = $derived(daily.filter((d) => d.mean != null) as { k: string; n: number; mean: number }[]);
  let lo = $derived(pts.length ? Math.min(...pts.map((p) => p.mean)) : 0);
  let hi = $derived(pts.length ? Math.max(...pts.map((p) => p.mean)) : 1);
  let pad = $derived(Math.max(300, (hi - lo) * 0.15));
  const x = (i: number, n: number) => PL + (n <= 1 ? (W - PL - PR) / 2 : (i / (n - 1)) * (W - PL - PR));
  let y = $derived((v: number) => PT + (1 - (v - (lo - pad)) / (hi + pad - (lo - pad))) * (H - PT - PB));
  let path = $derived(pts.map((p, i) => `${i ? 'L' : 'M'}${x(i, pts.length).toFixed(1)},${y(p.mean).toFixed(1)}`).join(' '));
  let sel = $state<number | null>(null);
  const short = (k: string) => new Date(k + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  function pick(e: PointerEvent) {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    if (pts.length) sel = Math.max(0, Math.min(pts.length - 1, Math.round(((px - PL) / (W - PL - PR)) * (pts.length - 1))));
  }
  // Cambio frente a hace una semana
  let trend = $derived.by(() => {
    if (pts.length < 4) return null;
    const recent = pts.slice(-3), before = pts.slice(-7, -3);
    if (!before.length) return null;
    const a = recent.reduce((s, p) => s + p.mean, 0) / recent.length;
    const b = before.reduce((s, p) => s + p.mean, 0) / before.length;
    return { diff: a - b };
  });

  const date = (t: number) => new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<div class="top">
  <section class="card goal">
    <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true" style="flex: 0 0 54px">
      <circle cx="32" cy="32" r="26" class="track" />
      <circle cx="32" cy="32" r="26" class="fill" class:done={pct >= 1}
        stroke-dasharray={`${pct * 163.4} 163.4`} transform="rotate(-90 32 32)" />
    </svg>
    <div>
      <span class="lbl">Hoy</span>
      <b class="display num">{today}<small>&nbsp;de&nbsp;{goal}</small></b>
      <span class="lbl">{pct >= 1 ? 'Meta cumplida' : `Faltan ${goal - today}`}</span>
    </div>
  </section>
  <section class="card streak">
    <span class="lbl">Racha</span>
    <b class="display num">{db.streak}<small>&nbsp;{db.streak === 1 ? 'día' : 'días'}</small></b>
    <span class="lbl">Mejor: {bestStreak} {bestStreak === 1 ? 'día' : 'días'}</span>
  </section>
</div>

<section class="card">
  <h3>Resoluciones por día</h3>
  <div class="bars" role="img" aria-label="Resoluciones en los últimos 14 días">
    <span class="goalline" style="bottom: {(goal / maxN) * 100}%"><em>Meta {goal}</em></span>
    {#each last14 as d}
      <div class="col">
        <span class="b" class:met={d.n >= goal} style="height: {(d.n / maxN) * 100}%">{#if d.n}<em class="num">{d.n}</em>{/if}</span>
        <small>{d.label}</small>
      </div>
    {/each}
  </div>
</section>

<section class="card">
  <h3>Promedio por día</h3>
  {#if pts.length >= 2}
    <p class="sel num">
      {#if sel != null}{short(pts[sel].k)}: <b>{fmt(pts[sel].mean)}</b> en {pts[sel].n} resoluciones
      {:else if trend}{trend.diff < 0 ? 'Vas mejorando' : 'Un poco más lento'}: {fmt(Math.abs(trend.diff))} s {trend.diff < 0 ? 'menos' : 'más'} que la semana anterior
      {:else}Toca la gráfica para ver cada día{/if}
    </p>
    <svg viewBox="0 0 {W} {H}" onpointerdown={pick} onpointermove={(e) => e.buttons && pick(e)} role="img" aria-label="Promedio por día">
      {#each [lo, (lo + hi) / 2, hi] as t}
        <line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} class="grid" />
        <text x={PL - 6} y={y(t) + 4} class="tick">{fmt(t, 1)}</text>
      {/each}
      <path d={path} class="line" />
      {#each pts as p, i}<circle cx={x(i, pts.length)} cy={y(p.mean)} r={sel === i ? 5 : 3} class="pt" class:on={sel === i} />{/each}
      <text x={PL} y={H - 4} class="tick start">{short(pts[0].k)}</text>
      <text x={W - PR} y={H - 4} class="tick">{short(pts[pts.length - 1].k)}</text>
    </svg>
  {:else}
    <p class="sel">Practica al menos dos días para ver tu evolución.</p>
  {/if}
</section>

<section class="card">
  <h3>Récords</h3>
  <ul class="recs">
    {#each records as r}
      <li><span>{r.k}</span><b class="num">{fmt(r.best)}</b><small>{r.best != null ? date(r.at) : 'Aún no'}</small></li>
    {/each}
  </ul>
  <p class="note">De todas tus sesiones.</p>
</section>

<style>
  .top { display: grid; grid-template-columns: 1.3fr 1fr; gap: 8px; margin: 4px 0 8px; }
  .card { background: var(--panel); border-radius: var(--r-m); padding: 14px 16px; margin-bottom: 8px; }
  .goal { display: flex; align-items: center; gap: 10px; margin: 0; padding: 12px; }
  .goal div, .streak { display: flex; flex-direction: column; gap: 2px; }
  .streak { margin: 0; }
  .lbl { font-size: 12px; color: var(--ink-2); }
  .top b { font-size: 26px; white-space: nowrap; }
  .top b small { font-size: 14px; font-weight: 500; color: var(--ink-2); font-stretch: 100%; }
  .track { fill: none; stroke: var(--panel-2); stroke-width: 7; }
  .fill { fill: none; stroke: var(--ph-cross); stroke-width: 7; stroke-linecap: round; transition: stroke-dasharray .4s; }
  .fill.done { stroke: var(--ok); }
  h3 { font-size: 15px; font-weight: 700; margin-bottom: 10px; }
  .bars { position: relative; display: grid; grid-template-columns: repeat(14, 1fr); gap: 4px; height: 120px; align-items: end; padding-top: 14px; }
  .col { display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; gap: 4px; }
  .b { width: 100%; max-width: 18px; background: var(--ph-cross); border-radius: 4px 4px 0 0; position: relative; min-height: 0; }
  .b.met { background: var(--ok); }
  .b em { position: absolute; top: -15px; left: 50%; transform: translateX(-50%); font-size: 10px; font-style: normal; color: var(--ink-2); }
  .col small { font-size: 10px; color: var(--ink-3); text-transform: uppercase; }
  .goalline { position: absolute; left: 0; right: 0; border-top: 1px dashed var(--ink-3); margin-bottom: 18px; pointer-events: none; }
  .goalline em { position: absolute; right: 0; top: -15px; font-size: 10px; font-style: normal; color: var(--ink-3); }
  svg { width: 100%; height: auto; display: block; touch-action: pan-y; }
  .grid { stroke: var(--line); opacity: .6; }
  .tick { fill: var(--ink-3); font-size: 10px; text-anchor: end; }
  .tick.start { text-anchor: start; }
  .line { fill: none; stroke: var(--ph-cross); stroke-width: 2; stroke-linejoin: round; }
  .pt { fill: var(--ph-cross); stroke: var(--panel); stroke-width: 2; }
  .pt.on { fill: var(--ink); }
  .sel { font-size: 13px; color: var(--ink-2); margin-bottom: 6px; min-height: 18px; }
  .sel b { color: var(--ink); }
  .recs { list-style: none; }
  .recs li { display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto auto; padding: 9px 0; border-bottom: 1px solid var(--line); }
  .recs li:last-child { border-bottom: 0; }
  .recs span { font-weight: 600; font-size: 15px; }
  .recs b { grid-row: span 2; align-self: center; font-size: 20px; font-weight: 750; }
  .recs small { font-size: 12px; color: var(--ink-3); }
  .note { font-size: 12px; color: var(--ink-3); margin-top: 6px; }
</style>
