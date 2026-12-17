<script lang="ts">
  import Sheet from './Sheet.svelte';
  import { db } from '../lib/db.svelte';
  import ReplayPlayer from './ReplayPlayer.svelte';
  import { toast } from '../lib/toast.svelte';
  import { shown, shownSeq } from '../lib/notation';
  import { fmt, fmtSolve, type Solve, type Penalty } from '../lib/stats';
  import { analyze } from '../lib/cfop/analysis';
  import { OLL_NAMES } from '../lib/cfop/cases';
  import PhaseBar from './PhaseBar.svelte';
  import OllDiagram from './OllDiagram.svelte';
  import { share } from '../lib/sharecard';
  import { liverec } from '../lib/liverec.svelte';

  let { solve, onclose }: { solve: Solve | null; onclose: () => void } = $props();

  const dark = new Set(['U', 'D', 'F', 'L']);
  let cur = $derived(solve ? db.solves.find((s) => s.id === solve.id) ?? solve : null);
  let tps = $derived(cur?.moves?.length && cur.time ? cur.moves.length / (cur.time / 1000) : 0);
  const date = (t: number) => new Date(t).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  let an = $derived(cur ? analyze(cur) : null);
  // Giros de la resolución agrupados por fase
  let groups = $derived.by(() => {
    if (!cur?.moves?.length) return [];
    if (!an) return [{ id: null as string | null, name: '', moves: cur.moves.map(([m]) => m) }];
    let i = 0;
    return an.phases.map((p) => {
      const g = { id: p.id as string | null, name: p.name, moves: cur!.moves!.slice(i, i + p.moves).map(([m]) => m) };
      i += p.moves;
      return g;
    }).filter((g) => g.moves.length);
  });

  function manualPhases(s: Solve) {
    const e = [...s.splits!, s.time];
    const names = ['Cruz', 'F2L', 'OLL', 'PLL'], ids = ['cross', 'f2l', 'oll', 'pll'] as const;
    return ids.map((id, i) => ({ id, name: names[i], time: Math.max(0, e[i] - (e[i - 1] ?? 0)) }));
  }
  async function pen(p: Penalty) { if (cur) await db.setPenalty(cur.id, cur.penalty === p ? 'ok' : p); }
  async function del() { if (cur) { await db.remove(cur.id); onclose(); } }
</script>

<Sheet open={!!cur} {onclose} title={cur ? fmtSolve(cur) : ''}>
  {#if cur}
    <p class="when">{date(cur.date)}{cur.smart ? ', medido con el cubo' : cur.typed ? ', escrito a mano' : ', medido tocando la pantalla'}</p>
    {#if !an && cur.splits?.length === 3}
      <h3>Fases</h3>
      <div class="phases"><PhaseBar phases={manualPhases(cur)} /></div>
    {/if}
    {#if cur.moves?.length && cur.penalty !== 'dnf'}
      {#key cur.id}<ReplayPlayer solve={cur} onmessage={(t) => toast.say(t)} />{/key}
    {/if}
    {#if cur.moves?.length}
      <div class="facts">
        <div><span>Giros</span><b class="num">{cur.moves.length}</b></div>
        <div><span>Por segundo</span><b class="num">{tps.toFixed(2)}</b></div>
        {#if cur.inspection != null}<div><span>Inspección</span><b class="num">{fmt(cur.inspection, 1)} s</b></div>{/if}
      </div>
    {/if}
    {#if an}
      <h3>Fases</h3>
      <div class="phases">
        <PhaseBar phases={an.phases} />
        <ul class="rows">
          {#each an.phases as p}
            <li>
              <span class="dotc" style="background: var(--ph-{p.id})"></span>
              <span class="pname">{p.name}</span>
              {#if p.skipped}
                <span class="skip">Saltada</span>
              {:else}
                <span class="pmeta num">{p.moves} giros, {p.tps.toFixed(1)} por segundo</span>
              {/if}
              <b class="num">{fmt(p.time)}</b>
              {#if p.id === 'f2l'}
                <div class="sub">
                  {#each an.pairs as t, i}<span class="num">Par {i + 1}: <b>{fmt(t)}</b></span>{/each}
                </div>
              {/if}
              {#if (p.id === 'oll' || p.id === 'pll') && !p.skipped}
                <div class="sub case">
                  {#if p.pattern}<OllDiagram pattern={p.pattern} size={40} />{/if}
                  <span>
                    {#if p.caseId}
                      <b>{p.id === 'oll' ? `OLL ${p.caseId}` : `${p.caseId}-perm`}</b>{#if p.id === 'oll' && OLL_NAMES[p.caseId]}&nbsp;({OLL_NAMES[p.caseId]}){/if}
                    {:else}
                      <b>Caso no reconocido</b>
                    {/if}
                    <small class="num">Reconocer: {fmt(p.recognition)} s</small>
                  </span>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {:else if cur.moves?.length && cur.penalty !== 'dnf'}
      <p class="noan">No se pudo dividir en fases: esta resolución no parece CFOP o le faltan giros.</p>
    {/if}

    <h3>Mezcla</h3>
    <p class="alg">{shownSeq(cur.scramble)}</p>
    {#if cur.moves?.length}
      <h3>Tu resolución</h3>
      {#each groups as g}
        {#if g.id}<p class="gname"><i style="background: var(--ph-{g.id})"></i>{g.name}</p>{/if}
        <div class="moves">
          {#each g.moves as m}
            <span class="mv" class:darktext={dark.has(m[0])} style="--c: var(--c-{m[0]})">{shown(m)}</span>
          {/each}
        </div>
      {/each}
    {/if}
    <div class="pen">
      <button class:on={cur.penalty === '+2'} onclick={() => pen('+2')}>+2</button>
      <button class:on={cur.penalty === 'dnf'} onclick={() => pen('dnf')}>DNF</button>
      <button class="del" onclick={del}>Borrar</button>
    </div>
    {#if liverec.has(cur.id)}
      <button class="sharebtn rec" disabled={liverec.saving} onclick={() => liverec.save()}>{liverec.saving ? 'Guardando video…' : 'Guardar video grabado'}</button>
    {/if}
    <button class="sharebtn" onclick={() => share(cur!)}>
      <svg viewBox="0 0 24 24"><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" /></svg>
      Compartir imagen
    </button>
  {/if}
</Sheet>

<style>
  .when { color: var(--ink-2); font-size: 14px; margin: 0 0 16px; }
  .facts { display: grid; grid-template-columns: repeat(3, 1fr); background: var(--panel-2); border-radius: var(--r-m); margin-bottom: 18px; }
  .facts div { display: flex; flex-direction: column; align-items: center; padding: 12px 4px; gap: 2px; }
  .facts span { color: var(--ink-2); font-size: 13px; }
  .facts b { font-size: 18px; }
  h3 { font-size: 14px; color: var(--ink-2); font-weight: 650; margin: 0 0 6px; }
  .alg { font-size: 17px; font-weight: 600; line-height: 1.5; word-spacing: 4px; margin-bottom: 18px; user-select: text; -webkit-user-select: text; }
  .moves { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 14px; }
  .gname { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--ink-2); margin-bottom: 6px; }
  .gname i { width: 8px; height: 8px; border-radius: 2px; }
  .phases { background: var(--panel-2); border-radius: var(--r-m); padding: 14px 14px 6px; margin-bottom: 18px; }
  .rows { list-style: none; margin-top: 14px; }
  .rows li { display: grid; grid-template-columns: 10px auto 1fr auto; column-gap: 8px; align-items: center; padding: 10px 0; border-top: 1px solid var(--line); }
  .dotc { width: 10px; height: 10px; border-radius: 3px; }
  .pname { font-weight: 700; font-size: 15px; }
  .pmeta { color: var(--ink-2); font-size: 12px; text-align: right; }
  .skip { color: var(--ink-3); font-size: 12px; text-align: right; }
  .rows li > b { font-size: 16px; min-width: 52px; text-align: right; }
  .sub { grid-column: 2 / -1; display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; font-size: 12px; color: var(--ink-2); }
  .sub b { color: var(--ink); font-weight: 650; }
  .sub.case { align-items: center; gap: 12px; }
  .sub.case span { display: flex; flex-direction: column; gap: 2px; font-size: 14px; }
  .sub.case small { font-size: 12px; color: var(--ink-2); }
  .noan { color: var(--ink-3); font-size: 13px; margin: -6px 0 18px; }
  .mv { min-width: 30px; height: 28px; padding: 0 5px; border-radius: 6px; background: var(--c); color: #fff; font-size: 13px; font-weight: 700; display: grid; place-items: center; }
  .mv.darktext { color: #13202C; }
  .pen { display: flex; gap: 8px; }
  .pen button { flex: 1; min-height: 48px; border-radius: var(--r-m); background: var(--panel-2); font-weight: 650; }
  .pen button.on { background: var(--bad); color: #fff; }
  .pen .del { color: var(--bad); }
  .sharebtn { width: 100%; min-height: 50px; margin-top: 8px; border-radius: var(--r-m); background: var(--ink); color: var(--mat-deep); font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 8px; }
  .sharebtn.rec { background: var(--panel-2); color: var(--ink); }
  .sharebtn svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
</style>
