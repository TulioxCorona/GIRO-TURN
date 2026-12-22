<script lang="ts">
  import { glide } from '../lib/glide';
  import PhaseBar from './PhaseBar.svelte';
  import OllDiagram from './OllDiagram.svelte';
  import { db } from '../lib/db.svelte';
  import { analyze, TYPICAL_SHARE, type Analysis, type PhaseId } from '../lib/cfop/analysis';
  import { OLL_NAMES, OLL_ALGS, withTop, ollPattern } from '../lib/cfop/cases';
  import { applyAlg, invertAlg } from '../lib/cfop/engine';
  import { SOLVED } from '../lib/cube-state';
  import { fmt } from '../lib/stats';

  let { onopen }: { onopen: (id: string) => void } = $props();

  const RANGES = [{ n: 12, t: 'Últimas 12' }, { n: 50, t: 'Últimas 50' }, { n: 0, t: 'Todas' }];
  let range = $state(12);

  /** Resoluciones con el cubo que se pudieron dividir en fases, de la más nueva a la más vieja. */
  let analyzed = $derived.by(() => {
    const out: { id: string; a: Analysis }[] = [];
    for (let i = db.solves.length - 1; i >= 0; i--) {
      const s = db.solves[i];
      if (!s.smart) continue;
      const a = analyze(s);
      if (a) out.push({ id: s.id, a });
      if (range && out.length >= range) break;
    }
    return out;
  });

  let maxTotal = $derived(Math.max(1, ...analyzed.slice(0, 30).map((x) => x.a.total)));
  const IDS: PhaseId[] = ['cross', 'f2l', 'oll', 'pll'];
  const NAMES: Record<PhaseId, string> = { cross: 'Cruz', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

  let avgPhases = $derived(IDS.map((id) => ({
    id, name: NAMES[id],
    time: avg(analyzed.map((x) => x.a.phases.find((p) => p.id === id)!.time)),
    moves: avg(analyzed.map((x) => x.a.phases.find((p) => p.id === id)!.moves)),
    tps: avg(analyzed.map((x) => x.a.phases.find((p) => p.id === id)!.tps).filter((v) => v > 0)),
  })));
  let total = $derived(avgPhases.reduce((a, p) => a + p.time, 0));
  let recog = $derived({
    oll: avg(analyzed.map((x) => x.a.phases[2]).filter((p) => !p.skipped).map((p) => p.recognition)),
    pll: avg(analyzed.map((x) => x.a.phases[3]).filter((p) => !p.skipped).map((p) => p.recognition)),
  });

  // Casos más lentos (al menos 2 veces)
  function slowest(kind: 'oll' | 'pll') {
    const m = new Map<string, number[]>();
    for (const x of analyzed) {
      const p = x.a.phases[kind === 'oll' ? 2 : 3];
      if (p.skipped || !p.caseId) continue;
      if (!m.has(p.caseId)) m.set(p.caseId, []);
      m.get(p.caseId)!.push(p.time);
    }
    return [...m].filter(([, v]) => v.length >= 2).map(([id, v]) => ({ id, avg: avg(v), n: v.length }))
      .sort((a, b) => b.avg - a.avg).slice(0, 4);
  }
  let slowOll = $derived(slowest('oll'));
  let slowPll = $derived(slowest('pll'));
  const ollPic = (id: string) => ollPattern(withTop(applyAlg(SOLVED, invertAlg(OLL_ALGS[id])), SOLVED[4]));

  // Dónde mejorar: lo que más se aleja de una resolución CFOP típica
  let tips = $derived.by(() => {
    if (analyzed.length < 3 || !total) return [];
    const out: { title: string; text: string; id: PhaseId }[] = [];
    const over = avgPhases.map((p) => ({ p, diff: p.time / total - TYPICAL_SHARE[p.id] })).sort((a, b) => b.diff - a.diff);
    const top = over[0];
    if (top.diff > 0.03) {
      const pct = Math.round((top.p.time / total) * 100), typ = Math.round(TYPICAL_SHARE[top.p.id] * 100);
      const advice: Record<PhaseId, string> = {
        cross: 'Planea la cruz completa durante la inspección y trata de hacerla en 8 giros o menos.',
        f2l: 'Busca el siguiente par mientras resuelves el actual: las pausas entre pares suelen ser lo que más tiempo se lleva.',
        oll: 'Aprende los casos de OLL que aún haces en dos pasos y practica reconocerlos desde varios ángulos.',
        pll: 'Practica reconocer la PLL viendo solo dos caras, sin girar el cubo antes del algoritmo.',
      };
      out.push({ id: top.p.id, title: `${top.p.name}: ${pct} % de tu tiempo`, text: `En una resolución CFOP típica es cerca del ${typ} %. ${advice[top.p.id]}` });
    }
    const worst = recog.oll > recog.pll ? { k: 'OLL', v: recog.oll, id: 'oll' as PhaseId } : { k: 'PLL', v: recog.pll, id: 'pll' as PhaseId };
    if (worst.v > 700) out.push({ id: worst.id, title: `Reconocer la ${worst.k}: ${fmt(worst.v)} s en promedio`, text: 'Es la pausa antes del primer giro del algoritmo. Con práctica de reconocimiento puede bajar a menos de medio segundo.' });
    const f2lTps = avgPhases[1].tps, llTps = avg([avgPhases[2].tps, avgPhases[3].tps].filter(Boolean));
    if (f2lTps && llTps && f2lTps < llTps * 0.7) out.push({ id: 'f2l', title: `F2L lento: ${f2lTps.toFixed(1)} giros por segundo`, text: `En la última capa vas a ${llTps.toFixed(1)}. Practica F2L lento pero sin pausas: la fluidez importa más que la velocidad de manos.` });
    return out.slice(0, 3);
  });
</script>

{#if analyzed.length === 0}
  <div class="empty">
    <p>Aún no hay resoluciones para analizar.</p>
    <p class="sub">Resuelve con tu cubo conectado usando CFOP: cada resolución se divide sola en cruz, F2L, OLL y PLL.</p>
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
            <td class="num">{p.moves.toFixed(1)}</td>
            <td class="num">{p.tps ? p.tps.toFixed(1) : '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="recog num">Reconocer OLL: <b>{fmt(recog.oll)} s</b> &nbsp; Reconocer PLL: <b>{fmt(recog.pll)} s</b></p>
  </section>

  {#if tips.length}
    <h2>Dónde mejorar</h2>
    {#each tips as t}
      <section class="tip" style="--ph: var(--ph-{t.id})">
        <b>{t.title}</b>
        <p>{t.text}</p>
      </section>
    {/each}
    <p class="ref">Las proporciones típicas son una referencia aproximada para CFOP.</p>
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
  .tip { background: var(--panel); border-radius: var(--r-m); padding: 14px 16px; margin-bottom: 8px; box-shadow: inset 4px 0 0 var(--ph); }
  .tip b { font-size: 15px; }
  .tip p { color: var(--ink-2); font-size: 14px; line-height: 1.45; margin-top: 4px; }
  .ref { font-size: 12px; color: var(--ink-3); }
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
