<script lang="ts">
  import { glide } from '../lib/glide';
  import PhaseBar from './PhaseBar.svelte';
  import OllDiagram from './OllDiagram.svelte';
  import { db } from '../lib/db.svelte';
  import { analyze, type Analysis, type PhaseId } from '../lib/cfop/analysis';
  import { OLL_NAMES, OLL_ALGS, withTop, ollPattern } from '../lib/cfop/cases';
  import { applyAlg, invertAlg } from '../lib/cfop/engine';
  import { SOLVED } from '../lib/cube-state';
  import { fmt } from '../lib/stats';
  import { tipsFor, MIN_SOLVES } from '../lib/coach';
  import TipCard from './TipCard.svelte';

  let { onopen }: { onopen: (id: string) => void } = $props();

  const RANGES = [{ n: 12, t: 'Últimas 12' }, { n: 50, t: 'Últimas 50' }, { n: 0, t: 'Todas' }];
  let range = $state(12);

  /** Resoluciones que se pudieron dividir en fases, de la más nueva a la más vieja. */
  let analyzed = $derived.by(() => {
    const out: { id: string; a: Analysis }[] = [];
    for (let i = db.solves.length - 1; i >= 0; i--) {
      const s = db.solves[i];
      if (s.penalty === 'dnf') continue;
      const a = analyze(s);
      if (a && a.quality !== 'approx') out.push({ id: s.id, a });
      if (range && out.length >= range) break;
    }
    return out;
  });
  let measured = $derived(analyzed.filter((x) => x.a.quality !== 'manual'));
  let tips = $derived(tipsFor(analyzed.map((x) => x.a)));

  let maxTotal = $derived(Math.max(1, ...analyzed.slice(0, 30).map((x) => x.a.total)));
  const IDS: PhaseId[] = ['cross', 'f2l', 'oll', 'pll'];
  const NAMES: Record<PhaseId, string> = { cross: 'Cruz', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

  let avgPhases = $derived(IDS.map((id) => ({
    id, name: NAMES[id],
    time: avg(analyzed.map((x) => x.a.phases.find((p) => p.id === id)!.time)),
    moves: avg(measured.map((x) => x.a.phases.find((p) => p.id === id)!.moves)),
    tps: avg(measured.map((x) => x.a.phases.find((p) => p.id === id)!.tps).filter((v) => v > 0)),
  })));
  let total = $derived(avgPhases.reduce((a, p) => a + p.time, 0));
  let recog = $derived({
    oll: avg(measured.map((x) => x.a.phases[2]).filter((p) => !p.skipped && !p.mistake).map((p) => p.recognition)),
    pll: avg(measured.map((x) => x.a.phases[3]).filter((p) => !p.skipped && !p.mistake).map((p) => p.recognition)),
  });

  // Casos más lentos (al menos 2 veces)
  function slowest(kind: 'oll' | 'pll') {
    const m = new Map<string, number[]>();
    for (const x of measured) {
      // Sin errores a medio caso ni resoluciones con muchos giros recuperados: ensuciarían el tiempo del caso
      if (x.a.added.length > 2) continue;
      const p = x.a.phases[kind === 'oll' ? 2 : 3];
      if (p.skipped || p.mistake || !p.caseId) continue;
      if (!m.has(p.caseId)) m.set(p.caseId, []);
      m.get(p.caseId)!.push(p.time);
    }
    return [...m].filter(([, v]) => v.length >= 2).map(([id, v]) => ({ id, avg: avg(v), n: v.length }))
      .sort((a, b) => b.avg - a.avg).slice(0, 4);
  }
  let slowOll = $derived(slowest('oll'));
  let slowPll = $derived(slowest('pll'));
  const ollPic = (id: string) => ollPattern(withTop(applyAlg(SOLVED, invertAlg(OLL_ALGS[id])), SOLVED[4]));

</script>

{#if analyzed.length === 0}
  <div class="empty">
    <p>Aún no hay resoluciones para analizar.</p>
    <p class="sub">Resuelve con tu cubo conectado usando CFOP: cada resolución se divide sola en cruz, F2L, OLL y PLL. Sin cubo inteligente, activa "Marcar fases con toques" en Ajustes.</p>
  </div>
{:else}
  <div class="seg" role="radiogroup" aria-label="Cuántas resoluciones" use:glide={{ kind: 'soft' }}>
    {#each RANGES as r}
      <button role="radio" aria-checked={range === r.n} class:on={range === r.n} onclick={() => (range = r.n)}>{r.t}</button>
    {/each}
  </div>

  <section class="card">
    <h3>Promedio por fase <small>({analyzed.length} {analyzed.length === 1 ? 'resolución' : 'resoluciones'})</small></h3>
    <PhaseBar phases={avgPhases} />
    <table>
      <thead><tr><th></th><th>Tiempo</th><th>Giros</th><th>Por seg.</th></tr></thead>
      <tbody>
        {#each avgPhases as p}
          <tr>
            <th><i style="background: var(--ph-{p.id})"></i>{p.name}</th>
            <td class="num">{fmt(p.time)}</td>
            <td class="num">{p.moves ? p.moves.toFixed(1) : '—'}</td>
            <td class="num">{p.tps ? p.tps.toFixed(1) : '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if measured.length}<p class="recog num">Reconocer OLL: <b>{fmt(recog.oll)} s</b> &nbsp; Reconocer PLL: <b>{fmt(recog.pll)} s</b></p>{/if}
  </section>

  {#if tips.length}
    <h2>Dónde mejorar</h2>
    <div class="tips">{#each tips as t (t.phase)}<TipCard tip={t} here />{/each}</div>
    <p class="ref">Ordenados por el tiempo que podrías ganar. Las proporciones típicas de CFOP son una referencia aproximada.</p>
  {:else if analyzed.length < MIN_SOLVES}
    <p class="ref">Con {MIN_SOLVES} resoluciones divididas en fases empiezan los consejos (llevas {analyzed.length}).</p>
  {/if}

  {#if slowOll.length || slowPll.length}
    <h2>Tus casos más lentos</h2>
    <div class="cases">
      {#each slowOll as c}
        <div class="case">
          <OllDiagram pattern={ollPic(c.id)} size={42} />
          <span><b>OLL {c.id}</b>{#if OLL_NAMES[c.id]}<small>{OLL_NAMES[c.id]}</small>{/if}</span>
          <span class="num r"><b>{fmt(c.avg)}</b><small>{c.n} veces</small></span>
        </div>
      {/each}
      {#each slowPll as c}
        <div class="case">
          <span class="pll">{c.id}</span>
          <span><b>{c.id}-perm</b></span>
          <span class="num r"><b>{fmt(c.avg)}</b><small>{c.n} veces</small></span>
        </div>
      {/each}
    </div>
  {/if}

  <h2>Por resolución</h2>
  <ul class="list">
    {#each analyzed.slice(0, 30) as x (x.id)}
      <li>
        <button onclick={() => onopen(x.id)}>
          <span class="mini" style="width: {(x.a.total / maxTotal) * 100}%">
            {#each x.a.phases as p}{#if p.time > 0}<i style="flex-grow: {p.time}; background: var(--ph-{p.id})"></i>{/if}{/each}
          </span>
          <b class="num">{fmt(x.a.total)}</b>
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .empty { padding: 40px 8px; }
  .empty p { font-size: 18px; font-weight: 650; }
  .empty .sub { font-size: 15px; font-weight: 400; color: var(--ink-2); margin-top: 8px; line-height: 1.45; max-width: 34ch; }
  .seg { display: flex; background: var(--panel); border-radius: 999px; padding: 3px; margin: 4px 0 12px; }
  .seg button { flex: 1; min-height: 36px; border-radius: 999px; font-size: 13px; font-weight: 600; color: var(--ink-2); }
  .seg button.on { background: var(--panel-2); color: var(--ink); }
  .card { background: var(--panel); border-radius: var(--r-m); padding: 16px; display: flex; flex-direction: column; gap: 14px; }
  h3 { font-size: 15px; font-weight: 700; }
  h3 small { font-weight: 400; color: var(--ink-2); font-size: 13px; }
  h2 { font-size: 17px; font-weight: 750; font-stretch: 112%; margin: 22px 0 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { padding: 7px 0; text-align: right; }
  thead th { font-size: 12px; color: var(--ink-2); font-weight: 500; }
  tbody th { text-align: left; font-weight: 600; display: flex; align-items: center; gap: 8px; }
  tbody th i { width: 9px; height: 9px; border-radius: 2px; }
  tbody tr + tr { border-top: 1px solid var(--line); }
  td { font-weight: 600; }
  .recog { font-size: 13px; color: var(--ink-2); }
  .recog b { color: var(--ink); }
  .tips { display: flex; flex-direction: column; gap: 8px; }
  .ref { font-size: 12px; color: var(--ink-3); margin-top: 10px; line-height: 1.4; }
  .cases { display: flex; flex-direction: column; gap: 6px; }
  .case { display: grid; grid-template-columns: 42px 1fr auto; gap: 12px; align-items: center; background: var(--panel); border-radius: var(--r-m); padding: 8px 14px 8px 10px; }
  .case span { display: flex; flex-direction: column; }
  .case small { font-size: 12px; color: var(--ink-2); }
  .case .r { align-items: flex-end; }
  .pll { width: 42px; height: 42px; border-radius: 10px; background: var(--panel-2); display: grid !important; place-items: center; font-weight: 750; font-size: 15px; font-stretch: 112%; }
  .list { list-style: none; }
  .list button { width: 100%; min-height: 46px; display: grid; grid-template-columns: 1fr 64px; gap: 12px; align-items: center; border-bottom: 1px solid var(--line); }
  .mini { display: flex; gap: 2px; height: 10px; }
  .mini i { flex-basis: 0; min-width: 3px; }
  .mini i:first-child { border-radius: 5px 0 0 5px; }
  .mini i:last-child { border-radius: 0 5px 5px 0; }
  .list b { text-align: right; font-size: 16px; }
</style>
