<script lang="ts">
  import { glide } from '../lib/glide';
  import Sheet from './Sheet.svelte';
  import LibDiagram from './LibDiagram.svelte';
  import type { Trainer, Mode } from '../lib/pll/trainer.svelte';
  import { fmt } from '../lib/stats';
  import { exportPllCsv } from '../lib/backup';
  import { toast } from '../lib/toast.svelte';
  import { sTap } from '../lib/sound';

  /** Tus tiempos del entrenador: por caso o todos, para ver, borrar o exportar. */
  let { open, onclose, t }: { open: boolean; onclose: () => void; t: Trainer } = $props();

  let mode = $state<Mode>(t.mode);
  let caseId = $state<string | null>(t.caseId);
  let confirmClear = $state(false);
  $effect(() => { if (open) { mode = t.mode; caseId = t.caseId; confirmClear = false; } });

  const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  let summary = $derived(t.ids.map((id) => {
    const ts = t.timesOf(id, mode);
    return { id, n: ts.length, best: ts.length ? Math.min(...ts) : null, avg: avg(ts.slice(-12)) };
  }).filter((r) => r.n));
  // Los más recientes primero, recordando su posición real para poder borrarlos
  let rows = $derived(caseId ? t.entriesOf(caseId, mode).map((r, i) => ({ ...r, i })).reverse() : []);
  let best = $derived(rows.length ? Math.min(...rows.map((r) => r.t)) : null);

  const when = (d: number) => {
    if (!d) return 'Antes';
    const x = new Date(d), now = new Date();
    const day = x.toDateString() === now.toDateString() ? 'Hoy' : new Date(now.getTime() - 86400000).toDateString() === x.toDateString() ? 'Ayer' : x.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    return `${day}, ${x.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}`;
  };

  function del(i: number) { if (caseId) { t.removeTime(caseId, mode, i); sTap(); } }
  function clear() {
    if (!confirmClear) { confirmClear = true; return; }
    t.clearTimes(caseId, mode); confirmClear = false; sTap();
    toast.say(caseId ? `Se borraron los tiempos de ${caseId}` : 'Se borraron todos los tiempos');
  }
  async function exportAll() {
    const out: { caso: string; modo: string; t: number; d: number; alg: string }[] = [];
    for (const m of ['single', 'chain'] as Mode[]) for (const id of t.ids) for (const r of t.entriesOf(id, m))
      out.push({ caso: id, modo: m === 'single' ? 'Uno por uno' : 'Seguidos', t: r.t, d: r.d, alg: t.algByKey(id, r.a) });
    if (!out.length) { toast.say('Aún no hay tiempos para exportar'); return; }
    try { await exportPllCsv(out); } catch { toast.say('No se pudo exportar'); }
  }
</script>

<Sheet {open} {onclose} title={t.cfg.kind === 'pll' ? 'Mis tiempos de PLL' : 'Mis tiempos de OLL'}>
  <div class="seg" role="group" aria-label="Modo" use:glide>
    <button class:on={mode === 'single'} onclick={() => { mode = 'single'; confirmClear = false; }}>Uno por uno</button>
    <button class:on={mode === 'chain'} onclick={() => { mode = 'chain'; confirmClear = false; }}>Seguidos</button>
  </div>

  {#if caseId}
    <div class="head">
      <button class="back" onclick={() => { caseId = null; confirmClear = false; }}>
        <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>Todos los casos
      </button>
      <span class="num">{rows.length ? `${rows.length} ${rows.length === 1 ? 'tiempo' : 'tiempos'}` : ''}</span>
    </div>
    <div class="caseHead">
      <LibDiagram d={{ kind: t.cfg.kind, alg: t.algOf(caseId) }} size={46} />
      <div><b class="display">{t.cfg.label(caseId)}</b><small class="num">{best != null ? `Mejor ${fmt(best)}   Promedio ${fmt(avg(rows.slice(0, 12).map((r) => r.t)) ?? 0)}` : 'Sin tiempos todavía'}</small></div>
    </div>
    {#if !rows.length}
      <p class="empty">Aún no tienes tiempos de {caseId} en este modo.</p>
    {:else}
      <ul class="times">
        {#each rows as r (r.i + '-' + r.d)}
          <li class:best={r.t === best}>
            <b class="num">{fmt(r.t)}</b>
            <span><small>{when(r.d)}</small>{#if t.optionsOf(caseId).length > 1 || r.a}<small class="alg">{t.algByKey(caseId, r.a)}{t.isDeleted(caseId, r.a) ? ' (borrado)' : ''}</small>{/if}</span>
            <button onclick={() => del(r.i)} aria-label="Borrar {fmt(r.t)}">
              <svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    {#if !summary.length}
      <p class="empty">Aún no tienes tiempos en este modo. Practica un caso y aparecerá aquí.</p>
    {:else}
      <div class="tbl">
        <span class="th">Caso</span><span class="th">Tiempos</span><span class="th">Mejor</span><span class="th">Promedio</span>
        {#each summary as r}
          <button class="tr" onclick={() => (caseId = r.id)}>
            <b>{t.cfg.kind === 'oll' ? `OLL ${r.id}` : r.id}</b><span class="num">{r.n}</span><span class="num">{fmt(r.best ?? 0)}</span><span class="num">{fmt(r.avg ?? 0)}</span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  <div class="foot">
    <button onclick={exportAll}>
      <svg viewBox="0 0 24 24"><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" /></svg>
      Exportar a CSV
    </button>
    {#if (caseId && rows.length) || (!caseId && summary.length)}
      <button class="danger" class:sure={confirmClear} onclick={clear}>
        {confirmClear ? 'Toca otra vez para borrar' : caseId ? `Borrar los de ${caseId}` : 'Borrar todos'}
      </button>
    {/if}
  </div>
  <p class="note">Tus tiempos también se guardan en el respaldo de Ajustes.</p>
</Sheet>

<style>
  .seg { display: grid; grid-template-columns: 1fr 1fr; background: var(--panel-2); border-radius: 999px; padding: 3px; margin-bottom: 12px; }
  .seg button { min-height: 36px; border-radius: 999px; font-weight: 650; font-size: 14px; color: var(--ink-2); }
  .seg button.on { background: var(--ink); color: var(--mat-deep); }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
  .head span { color: var(--ink-2); font-size: 13px; }
  .back { display: flex; align-items: center; gap: 2px; min-height: 36px; padding-right: 8px; font-size: 14px; font-weight: 650; color: var(--ink-2); }
  svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .caseHead { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
  .caseHead div { display: flex; flex-direction: column; gap: 2px; }
  .caseHead b { font-size: 24px; line-height: 1; }
  .caseHead small { color: var(--ink-2); font-size: 13px; white-space: pre; }
  .empty { color: var(--ink-2); font-size: 14px; padding: 18px 0; }
  .times { list-style: none; display: flex; flex-direction: column; gap: 4px; }
  .times li { display: grid; grid-template-columns: 84px 1fr 40px; align-items: center; gap: 8px; padding: 6px 4px 6px 12px; border-radius: var(--r-m); background: var(--panel-2); }
  .times li.best { box-shadow: inset 3px 0 0 var(--ok); }
  .times b { font-size: 18px; font-weight: 750; }
  .times span { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .times small { color: var(--ink-2); font-size: 12px; }
  .times small.alg { color: var(--ink-3); }
  .times button { width: 40px; height: 40px; display: grid; place-items: center; color: var(--ink-3); border-radius: 50%; }
  .times button:active { color: var(--bad); }
  .tbl { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; row-gap: 4px; }
  .th { font-size: 12px; color: var(--ink-3); font-weight: 650; padding: 0 10px 2px; }
  .tr { display: contents; }
  .tr > * { padding: 11px 10px; background: var(--panel-2); font-size: 14px; }
  .tr > :first-child { border-radius: var(--r-m) 0 0 var(--r-m); }
  .tr > :last-child { border-radius: 0 var(--r-m) var(--r-m) 0; }
  .tr:active > * { background: var(--panel); }
  .foot { display: flex; gap: 8px; margin-top: 14px; }
  .foot button { flex: 1; min-height: 46px; border-radius: var(--r-m); background: var(--panel-2); font-weight: 650; font-size: 14px; display: flex; align-items: center; justify-content: center; gap: 6px; }
  .foot .danger { color: var(--bad); }
  .foot .danger.sure { background: var(--bad); color: #fff; }
  .note { color: var(--ink-3); font-size: 12px; margin-top: 10px; text-align: center; }
</style>
