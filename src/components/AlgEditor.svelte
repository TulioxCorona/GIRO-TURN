<script lang="ts">
  import { tick } from 'svelte';
  import Sheet from './Sheet.svelte';
  import LibDiagram from './LibDiagram.svelte';
  import { algEdit } from '../lib/algedit.svelte';
  import { pll, oll, type Trainer } from '../lib/pll/trainer.svelte';
  import { readAlg, solves } from '../lib/pll/custom';
  import { toast } from '../lib/toast.svelte';
  import { sTap } from '../lib/sound';

  let text = $state('');
  let field = $state<HTMLTextAreaElement>();
  let phoneKeys = $state(false);

  $effect(() => {
    if (!algEdit.open) return;
    text = algEdit.k != null && algEdit.t && algEdit.id ? algEdit.t.algByKey(algEdit.id, algEdit.k) : '';
    phoneKeys = false;
    void tick().then(() => { field?.focus({ preventScroll: true }); field?.setSelectionRange(text.length, text.length); });
  });

  const name = (t: Trainer, id: string) => t.cfg.label(id) + (t.cfg.sub(id) ? ` (${t.cfg.sub(id)})` : '');
  let read = $derived(readAlg(text));
  let hit = $derived(read.ok ? solves(read.alg) : null);
  /** El caso que resuelve lo que llevas escrito. */
  let found = $derived(hit && hit.kind !== 'none' ? { t: hit.kind === 'pll' ? pll : oll, id: hit.id } : null);
  let asked = $derived(algEdit.t && algEdit.id ? { t: algEdit.t, id: algEdit.id } : null);
  let match = $derived(!!found && (!asked || (found.t === asked.t && found.id === asked.id)));
  let dup = $derived(found && read.ok ? found.t.findSame(found.id, read.alg) : null);
  let same = $derived(!!dup && dup.k === algEdit.k);
  let pic = $derived(match && found && read.ok ? { t: found.t, alg: read.alg } : asked ? { t: asked.t, alg: asked.t.algOf(asked.id) } : found && read.ok ? { t: found.t, alg: read.alg } : null);

  let msg = $derived.by((): { tone: 'ok' | 'bad' | 'wait'; text: string } => {
    if (!read.ok) return read.empty ? { tone: 'wait', text: asked ? 'Escríbelo desde que ves el caso hasta que queda resuelto.' : 'Escríbelo y reconozco de qué caso es.' } : { tone: 'bad', text: read.error };
    if (!hit || hit.kind === 'none') return hit?.why === 'nothing' ? { tone: 'wait', text: 'Hasta aquí, el cubo queda igual que al principio.' } : { tone: 'wait', text: 'Aún no resuelve ningún caso. Si ya lo terminaste, revisa los giros.' };
    if (!match) return { tone: 'bad', text: `Este es para ${name(found!.t, found!.id)}, no para ${name(asked!.t, asked!.id)}.` };
    if (dup && !same) return { tone: 'ok', text: `Ya está en la lista de ${name(found!.t, found!.id)}.` };
    return { tone: 'ok', text: `Resuelve ${name(found!.t, found!.id)} en ${read.moves} giros.` };
  });
  let canSave = $derived(!!found && !same);
  let label = $derived(!found ? 'Guardar' : dup && !same ? (match ? 'Usar ese' : `Usarlo en ${found.t.cfg.label(found.id)}`) : same ? 'Sin cambios' : match ? 'Guardar' : `Guardar en ${found.t.cfg.label(found.id)}`);

  function save() {
    if (!canSave || !found || !read.ok) return;
    // Se leen antes de guardar: al agregarlo, él mismo ya aparece en la lista
    const { t, id } = found, was = dup;
    if (was) t.setFav(id, was.k);
    else if (algEdit.k != null && match) t.editMine(id, algEdit.k, read.alg);
    else t.addMine(id, read.alg);
    toast.say(`${was ? 'Ahora usas ese' : 'Guardado. Ahora usas el tuyo'} en ${t.cfg.label(id)}`);
    algEdit.saved(t, id);
  }

  // ---------- Teclado de cubo ----------
  const KEYS = ['R', 'U', 'F', 'L', 'D', 'B', 'r', 'u', 'f', 'l', 'd', 'b', 'M', 'E', 'S', 'x', 'y', 'z'];
  async function put(next: string, at: number) {
    text = next; sTap();
    await tick();
    field?.focus({ preventScroll: true }); field?.setSelectionRange(at, at);
    if (field && at === next.length) field.scrollTop = field.scrollHeight;
  }
  const caret = () => ({ a: field?.selectionStart ?? text.length, b: field?.selectionEnd ?? text.length });
  function type(key: string) {
    const { a, b } = caret();
    let left = text.slice(0, a), right = text.slice(b);
    // Dentro de un giro (entre la R y su apóstrofo) se escribe después de él
    const rest = /^[w2']+/.exec(right)?.[0] ?? '';
    left += rest; right = right.slice(rest.length);
    if (left && !/[\s(]$/.test(left)) left += ' ';
    left += key;
    if (right && !/^[\s)]/.test(right)) right = ' ' + right;
    void put(left + right, left.length);
  }
  /** ' y 2 se aplican al giro que está antes del cursor; otra vez, se quitan. */
  function mod(m: "'" | '2') {
    const { a } = caret();
    const g = /([A-Za-z]w?)([2']*)(\s*)$/.exec(text.slice(0, a));
    if (!g) return;
    const rest = /^[2']+/.exec(text.slice(a))?.[0] ?? '';
    const base = text.slice(0, a - g[2].length - g[3].length), now = g[2] + rest;
    const suf = now === m ? '' : m;
    void put(base + suf + g[3] + text.slice(a + rest.length), base.length + suf.length + g[3].length);
  }
  function del() {
    const { a, b } = caret();
    if (a !== b) { void put(text.slice(0, a) + text.slice(b), a); return; }
    const left = text.slice(0, a).replace(/\s*([A-Za-z]w?[2']*|.)\s*$/, '');
    void put(left + text.slice(a), left.length);
  }
  function keyboard() { phoneKeys = !phoneKeys; void tick().then(() => { field?.blur(); field?.focus(); }); }
</script>

<Sheet open={algEdit.open} onclose={() => algEdit.close()} title={algEdit.k != null ? 'Corregir algoritmo' : 'Anotar algoritmo'}>
  <div class="ed">
  <div class="top">
    {#if pic}<LibDiagram d={{ kind: pic.t.cfg.kind, alg: pic.alg }} size={62} />{:else}<span class="q" aria-hidden="true">?</span>{/if}
    <div>
      <b class="display">{asked ? asked.t.cfg.label(asked.id) : found ? found.t.cfg.label(found.id) : 'OLL o PLL'}</b>
      <p class="msg {msg.tone}" role="status">{msg.text}</p>
    </div>
  </div>
  <textarea
    bind:this={field} bind:value={text} rows="2" aria-label="Algoritmo"
    inputmode={phoneKeys ? 'text' : 'none'} autocapitalize="off" autocomplete="off" spellcheck="false" {...{ autocorrect: 'off' }}
    placeholder="R U R' U'"
    onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
  ></textarea>
  {#if !phoneKeys}
    <!-- Presionar una tecla no le quita el cursor al texto -->
    <div class="keys" role="group" aria-label="Teclado de giros" onpointerdown={(e) => e.preventDefault()}>
      {#each KEYS as k}<button class:wide={'rufldb'.includes(k)} class:mid={'MESxyz'.includes(k)} onclick={() => type(k)}>{k}</button>{/each}
      <button class="m" onclick={() => mod("'")} aria-label="Al revés">'</button>
      <button class="m" onclick={() => mod('2')} aria-label="Doble">2</button>
      <button class="m" onclick={del} aria-label="Borrar giro"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7zM11.5 9.5l5 5M16.5 9.5l-5 5" /></svg></button>
    </div>
  {/if}
  <button class="swap" onclick={keyboard}>{phoneKeys ? 'Usar el teclado de giros' : 'Usar el teclado del teléfono'}</button>
  <button class="okbtn" disabled={!canSave} onclick={save}>{label}</button>
  <p class="hint">Para pegar uno copiado, mantén presionado el texto. Se aceptan paréntesis, repeticiones como (R U R' U')2 y giros anchos como Rw.</p>
  </div>
</Sheet>

<style>
  .top { display: flex; align-items: center; gap: 14px; min-height: 68px; }
  .top div { flex: 1; min-width: 0; }
  .top b { font-size: 21px; }
  .q { width: 62px; height: 62px; border-radius: 10px; background: var(--panel-2); display: grid; place-items: center; font-size: 26px; font-weight: 750; color: var(--ink-3); flex: none; }
  .msg { font-size: 14px; line-height: 1.35; margin-top: 3px; min-height: 2.7em; color: var(--ink-2); }
  .msg.ok { color: var(--ok); font-weight: 650; }
  .msg.bad { color: var(--bad); font-weight: 650; }
  textarea { width: 100%; display: block; margin: 8px 0 10px; padding: 11px 13px; border: 0; border-radius: var(--r-m); background: var(--panel-2); color: var(--ink); font: inherit; font-size: 19px; font-weight: 650; line-height: 1.4; word-spacing: 3px; resize: none; user-select: text; -webkit-user-select: text; }
  textarea:focus { outline: 2px solid var(--ink-3); outline-offset: -2px; }
  textarea::placeholder { color: var(--ink-3); font-weight: 500; }
  .keys { display: grid; grid-template-columns: repeat(6, 1fr); gap: 5px; }
  .keys button { min-height: 46px; border-radius: 10px; background: var(--panel-2); font-size: 18px; font-weight: 750; }
  .keys .wide { color: var(--ink-2); }
  .keys .mid { min-height: 40px; font-size: 16px; color: var(--ink-2); }
  .keys .m { grid-column: span 2; font-size: 22px; background: var(--ink); color: var(--mat-deep); display: grid; place-items: center; }
  .keys button:active { background: var(--ink-3); }
  .keys svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .swap { display: block; margin: 4px auto 0; min-height: 42px; padding: 0 14px; color: var(--ink-2); font-size: 14px; font-weight: 600; }
  .okbtn { width: 100%; min-height: 50px; margin-top: 4px; border-radius: var(--r-m); background: var(--ok); color: #fff; font-weight: 700; font-size: 16px; }
  .okbtn:disabled { background: var(--panel-2); color: var(--ink-3); }
  .hint { color: var(--ink-3); font-size: 12.5px; line-height: 1.4; margin-top: 10px; }
  @media (orientation: landscape) and (max-height: 620px) {
    .ed { display: grid; grid-template-columns: 1fr 1fr; column-gap: 16px; align-items: start; }
    .top, textarea, .okbtn, .hint { grid-column: 1; }
    .keys { grid-column: 2; grid-row: 1 / span 4; }
    .swap { grid-column: 2; grid-row: 5; }
    .okbtn { margin-top: 0; }
    .keys button, .keys .mid { min-height: 44px; }
    .hint { font-size: 12px; }
  }
</style>
