<script lang="ts">
  import { glide } from '../lib/glide';
  import LibDiagram from './LibDiagram.svelte';
  import CasePlayer from './CasePlayer.svelte';
  import Sheet from './Sheet.svelte';
  import PllTrainer from './PllTrainer.svelte';
  import { pll, oll } from '../lib/pll/trainer.svelte';
  let trainer = $state<null | 'pll' | 'oll'>(null);
  let recog = $state<null | 'pll' | 'oll'>(null);
  let crossOpen = $state(false);
  let f2lOpen = $state(false);
  import CrossPractice from './CrossPractice.svelte';
  import F2lPractice from './F2lPractice.svelte';
  import RecogGame from './RecogGame.svelte';
  import AlgPicker from './AlgPicker.svelte';
  import { algEdit } from '../lib/algedit.svelte';
  import { intent } from '../lib/intent.svelte';
  $effect(() => {
    if (!intent.pending || intent.pending.tool === 'phases') return;
    const { tool, ids } = intent.take()!;
    if (tool === 'cross') { sectionId = 'cross'; crossOpen = true; return; }
    if (tool === 'f2l') { sectionId = 'f2l'; f2lOpen = true; return; }
    const kind = tool.endsWith('oll') ? 'oll' : 'pll';
    sectionId = kind;
    if (tool.startsWith('recog')) recog = kind;
    else { if (ids?.length) (kind === 'pll' ? pll : oll).focus(ids); trainer = kind; }
  });
  import { PUZZLES, type PuzzleId } from '../lib/puzzles';
  import { sectionsFor, loadStore, saveStore, type AlgCase, type CaseStatus } from '../lib/library';
  import { sTap, sToggle } from '../lib/sound';

  let puzzle = $state<PuzzleId>('333');
  let sections = $derived(sectionsFor(puzzle));
  let sectionId = $state('');
  let section = $derived(sections.find((s) => s.id === sectionId) ?? sections[0]);
  /** En OLL y PLL cada caso tiene varios algoritmos (el entrenador guarda cuál usas y los tuyos). */
  const own = (c: AlgCase) => {
    const m = /^333-(oll|pll)-(.+)$/.exec(c.id);
    return m ? { t: m[1] === 'pll' ? pll : oll, id: m[2] } : null;
  };
  const algOf = (c: AlgCase) => { const o = own(c); return o ? o.t.algOf(o.id) : c.alg; };
  const picOf = (c: AlgCase) => { const o = own(c); return o ? { kind: o.t.cfg.kind, alg: algOf(c) } as AlgCase['diagram'] : c.diagram; };
  const mine = (c: AlgCase) => { const o = own(c); return !!o && o.t.hasMine(o.id); };
  let two = $derived(section?.id === 'oll' || section?.id === 'pll');

  type Filter = 'all' | 'learning' | 'known' | 'fav' | 'mine';
  let filter = $state<Filter>('all');
  let store = $state(loadStore());
  let open = $state<AlgCase | null>(null);

  function setPuzzle(p: PuzzleId) { puzzle = p; sectionId = ''; localStorage.setItem('giro.libPuzzle', p); sTap(); }

  const status = (id: string): CaseStatus => store[id]?.s ?? null;
  const fav = (id: string) => !!store[id]?.fav;
  function setStatus(id: string, s: CaseStatus) {
    const next = status(id) === s ? null : s;
    store = { ...store, [id]: { ...store[id], s: next } };
    saveStore($state.snapshot(store));
    sToggle(next != null);
  }
  function toggleFav(id: string) {
    store = { ...store, [id]: { ...store[id], fav: !fav(id) } };
    saveStore($state.snapshot(store));
    sToggle(fav(id));
  }

  let cases = $derived((section?.cases ?? []).filter((c) =>
    filter === 'all' || (filter === 'mine' ? !two || mine(c) : filter === 'fav' ? fav(c.id) : status(c.id) === filter)));
  let known = $derived((section?.cases ?? []).filter((c) => status(c.id) === 'known').length);
  const FILTERS: { id: Filter; t: string }[] = [
    { id: 'all', t: 'Todos' }, { id: 'learning', t: 'Aprendiendo' }, { id: 'known', t: 'Me los sé' }, { id: 'fav', t: 'Favoritos' }, { id: 'mine', t: 'Con los míos' },
  ];
  const verified = (p: PuzzleId) => p === '333' || p === '222';
</script>

<div class="screen">
  {#if sections.length > 1}
    <div class="secs" use:glide={{ kind: 'line' }}>
      {#each sections as s}
        <button class:on={section?.id === s.id} onclick={() => { sectionId = s.id; sTap(); }}>{s.name}</button>
      {/each}
    </div>
  {/if}

  {#if section && section.id === 'cross'}
    <div class="head"><h2 class="display">Cruz</h2></div>
    <button class="train" onclick={() => { crossOpen = true; sTap(); }}>
      <span><b>Practicar cruz</b><small>Mezclas por nivel, tu tiempo y tus giros contra la solución óptima</small></span>
      <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
    </button>
    <p class="intro">{section.intro}</p>
    <ul class="tips">
      <li><b>Planea toda la cruz</b> en la inspección, no solo la primera arista. Al principio, cuenta los giros con los ojos.</li>
      <li><b>Hazla abajo.</b> Planear con la cruz abajo te deja ver el F2L desde el primer momento.</li>
      <li><b>Piensa en pares de aristas</b> que ya están juntas o a un giro de estarlo.</li>
      <li><b>Mira la solución óptima</b> al terminar; poco a poco empezarás a verlas tú.</li>
    </ul>
  {:else if section && section.id === 'f2l'}
    <div class="head"><h2 class="display">F2L</h2></div>
    <button class="train" onclick={() => { f2lOpen = true; sTap(); }}>
      <span><b>Practicar F2L</b><small>Empieza con la cruz hecha y encadena uno tras otro sin armar el cubo</small></span>
      <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
    </button>
    <p class="intro">{section.intro}</p>
    <ul class="tips">
      <li><b>Ve más lento para ir más rápido.</b> Si giras sin pausas entre pares, tardas menos aunque muevas menos las manos.</li>
      <li><b>Busca el siguiente par</b> mientras metes el actual: ese ya lo tienes en los dedos.</li>
      <li><b>Evita girar el cubo completo.</b> Muchos pares de atrás entran bien desde donde estás.</li>
      <li><b>Empieza por los de atrás.</b> Los de adelante los ves todo el tiempo; los de atrás no.</li>
    </ul>
  {:else if section}
    <div class="head">
      <h2 class="display">{section.name}</h2>
      <span class="prog num">{known} de {section.cases.length} aprendidos</span>
    </div>
    <span class="pbar"><i style="width: {(known / Math.max(1, section.cases.length)) * 100}%"></i></span>
    {#if section.id === 'pll' || section.id === 'oll'}
      <button class="train" onclick={() => { trainer = section.id as 'pll' | 'oll'; sTap(); }}>
        <span><b>{section.id === 'pll' ? 'Entrenar PLL' : 'Entrenar OLL'}</b><small>Arma cada caso en tu cubo, practícalo y mide tus tiempos</small></span>
        <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
      </button>
      <button class="recog" onclick={() => { recog = section.id as 'pll' | 'oll'; sTap(); }}>
        <span><b>Reconocer casos</b><small>Adivina cuál es contra reloj, sin el cubo</small></span>
        <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
      </button>
    {/if}
    {#if section.intro}<p class="intro">{section.intro}</p>{/if}
    {#if two}
      <button class="note1" onclick={() => { algEdit.add(null, null, (t, id) => { sectionId = t.cfg.kind; open = sections.find((s) => s.id === t.cfg.kind)?.cases.find((c) => c.id === t.cfg.lib + id) ?? null; }); sTap(); }}>
        <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>Anotar un algoritmo mío
      </button>
    {/if}

    <div class="filters">
      {#each FILTERS.filter((f) => f.id !== 'mine' || two) as f}
        <button class:on={filter === f.id} onclick={() => (filter = f.id)}>{f.t}</button>
      {/each}
    </div>

    {#if !cases.length}
      <p class="empty">{filter === 'mine' ? 'Aún no has anotado ninguno. Escríbelo y la app reconoce de qué caso es.' : 'Ningún caso con este filtro todavía.'}</p>
    {/if}
    <ul class="list">
      {#each cases as c (c.id)}
        <li class:known={status(c.id) === 'known'}>
          <button class="card" onclick={() => (open = c)}>
            <LibDiagram d={picOf(c)} size={58} />
            <span class="txt">
              <b>{c.name}{#if fav(c.id)}<svg class="star" viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z" /></svg>{/if}</b>
              <code>{algOf(c)}</code>
              {#if own(c)?.t.usesMine(own(c)!.id)}<small class="minet">Mío</small>{/if}
            </span>
            {#if status(c.id)}<span class="badge" class:k={status(c.id) === 'known'}>{status(c.id) === 'known' ? 'Me lo sé' : 'Aprendiendo'}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if crossOpen}<CrossPractice onclose={() => (crossOpen = false)} />{/if}
{#if f2lOpen}<F2lPractice onclose={() => (f2lOpen = false)} />{/if}
{#if recog}<RecogGame t={recog === 'pll' ? pll : oll} onclose={() => (recog = null)} />{/if}
{#if trainer}<PllTrainer t={trainer === 'pll' ? pll : oll} onclose={() => { pll.unfocus(); oll.unfocus(); trainer = null; }} />{/if}

<Sheet open={!!open} onclose={() => (open = null)} title={open?.name ?? ''}>
  {#if open}
    {#if puzzle === '333'}
      {#key open.id + algOf(open)}<CasePlayer alg={algOf(open)} />{/key}
    {:else}
      <div class="bigd"><LibDiagram d={open.diagram} size={150} /></div>
      <p class="alg">{open.alg}</p>
    {/if}
    {#if open.note}<p class="note">{open.note}</p>{/if}
    {#if own(open)}
      {@const o = own(open)!}
      <h3 class="ah">Algoritmos</h3>
      <AlgPicker t={o.t} id={o.id} onsheet />
    {/if}
    <div class="acts">
      <button class:on={status(open.id) === 'learning'} onclick={() => setStatus(open!.id, 'learning')}>Aprendiendo</button>
      <button class:on={status(open.id) === 'known'} class:k={status(open.id) === 'known'} onclick={() => setStatus(open!.id, 'known')}>Me lo sé</button>
      <button class="favb" class:on={fav(open.id)} onclick={() => toggleFav(open!.id)} aria-label="Favorito" aria-pressed={fav(open.id)}>
        <svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z" /></svg>
      </button>
    </div>
  {/if}
</Sheet>

<style>
  .screen { height: 100%; overflow-y: auto; padding: 0 16px 24px; }
  .pz { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; margin: 0 -16px 10px; padding: 2px 16px; }
  .pz::-webkit-scrollbar { display: none; }
  .pz button { flex: 0 0 auto; min-height: 40px; padding: 0 16px; border-radius: 999px; background: var(--panel); font-size: 14px; font-weight: 650; color: var(--ink-2); }
  .pz button.on { background: var(--ink); color: var(--mat-deep); }
  .secs { display: flex; gap: 4px; border-bottom: 1px solid var(--line); margin: 0 -16px 14px; padding: 0 12px; overflow-x: auto; scrollbar-width: none; }
  .secs button { flex: 0 0 auto; min-height: 42px; padding: 0 10px; font-size: 14px; font-weight: 650; color: var(--ink-3); border-bottom: 2.5px solid transparent; margin-bottom: -1px; }
  .secs button.on { color: var(--ink); border-bottom-color: var(--ink); }
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
  h2 { font-size: 24px; }
  .prog { font-size: 13px; color: var(--ink-2); white-space: nowrap; }
  .pbar { display: block; height: 5px; border-radius: 3px; background: var(--panel); margin: 8px 0 10px; overflow: hidden; }
  .pbar i { display: block; height: 100%; background: var(--ok); border-radius: 3px; transition: width .3s; }
  .intro { color: var(--ink-2); font-size: 14px; line-height: 1.45; }
  .caution { color: var(--ink-3); font-size: 12px; line-height: 1.4; margin-top: 6px; }
  .filters { display: flex; gap: 6px; margin: 14px 0 10px; overflow-x: auto; scrollbar-width: none; }
  .filters button { flex: 0 0 auto; min-height: 34px; padding: 0 12px; border-radius: 999px; font-size: 13px; font-weight: 600; color: var(--ink-2); box-shadow: inset 0 0 0 1px var(--line); }
  .filters button.on { background: var(--panel-2); color: var(--ink); box-shadow: none; }
  .minet { font-size: 12px; font-weight: 650; color: var(--ok); }
  .ah { font-size: 15px; margin: 18px 0 8px; }
  .note1 { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; margin-top: 12px; border-radius: var(--r-m); box-shadow: inset 0 0 0 1.5px var(--line); font-size: 14.5px; font-weight: 650; }
  .note1 svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; }
  .empty { color: var(--ink-3); font-size: 14px; padding: 20px 0; }
  .list { list-style: none; display: flex; flex-direction: column; gap: 6px; }
  .card { width: 100%; display: grid; grid-template-columns: 58px 1fr auto; gap: 12px; align-items: center; text-align: left; background: var(--panel); border-radius: var(--r-m); padding: 10px 12px; }
  .card:active { background: var(--panel-2); }
  li.known .card { box-shadow: inset 3px 0 0 var(--ok); }
  .txt { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .txt b { font-size: 15px; display: flex; align-items: center; gap: 6px; }
  .star { width: 14px; height: 14px; fill: var(--c-D); }
  code { font-family: inherit; font-size: 13px; color: var(--ink-2); line-height: 1.4; word-spacing: 2px; }
  .badge { font-size: 11px; font-weight: 650; padding: 4px 8px; border-radius: 999px; background: var(--panel-2); color: var(--ink-2); white-space: nowrap; }
  .badge.k { background: rgba(24, 179, 90, .18); color: var(--ok); }
  .bigd { display: grid; place-items: center; padding: 8px 0 14px; }
  .alg { font-size: 19px; font-weight: 650; text-align: center; line-height: 1.5; word-spacing: 4px; user-select: text; -webkit-user-select: text; }
  .note { color: var(--ink-2); font-size: 14px; line-height: 1.45; margin: 14px 0 0; }
  .acts { display: flex; gap: 8px; margin-top: 18px; }
  .acts button { flex: 1; min-height: 48px; border-radius: var(--r-m); background: var(--panel-2); font-weight: 650; }
  .acts button.on { background: var(--ink); color: var(--mat-deep); }
  .acts button.on.k { background: var(--ok); color: #fff; }
  .acts .favb { flex: 0 0 56px; display: grid; place-items: center; }
  .favb svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
  .favb.on { background: var(--panel-2) !important; color: var(--c-D) !important; }
  .favb.on svg { fill: var(--c-D); }
  .train { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left; padding: 14px 14px 14px 16px; margin: 4px 0 10px; border-radius: var(--r-m); background: var(--ok); color: #fff; }
  .tips { list-style: none; display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
  .tips li { background: var(--panel); border-radius: var(--r-m); padding: 12px 14px; color: var(--ink-2); font-size: 14px; line-height: 1.45; }
  .tips b { color: var(--ink); }
  .recog { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 10px; text-align: left; padding: 12px 14px 12px 16px; margin: -4px 0 10px; border-radius: var(--r-m); background: var(--panel); }
  .recog span { display: flex; flex-direction: column; gap: 2px; }
  .recog small { font-size: 13px; color: var(--ink-2); }
  .recog svg { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
  .train span { display: flex; flex-direction: column; gap: 2px; }
  .train b { font-size: 16px; }
  .train small { font-size: 13px; color: rgba(255, 255, 255, .85); }
  .train svg { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
</style>
