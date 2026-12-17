<script lang="ts">
  import Sheet from './Sheet.svelte';
  import { db } from '../lib/db.svelte';
  import { PUZZLES, puzzleName, type PuzzleId } from '../lib/puzzles';
  import { timer } from '../lib/timer.svelte';

  let { open, onclose }: { open: boolean; onclose: () => void } = $props();
  let name = $state('');
  let editing = $state<string | null>(null);
  let editName = $state('');
  let confirmDel = $state<string | null>(null);
  let newPuzzle = $state<PuzzleId>('333');

  async function create() { await db.createSession(name || puzzleName(newPuzzle), newPuzzle); name = ''; timer.newScramble(); onclose(); }
  async function choose(id: string) { const before = db.puzzle; await db.open(id); if (db.puzzle !== before || timer.phase === 'scrambling') timer.newScramble(); onclose(); }
  async function rename(id: string) { await db.renameSession(id, editName); editing = null; }
  async function del(id: string) { await db.deleteSession(id); confirmDel = null; }
</script>

<Sheet {open} {onclose} title="Sesiones">
  <ul>
    {#each db.sessions as s (s.id)}
      <li class:cur={s.id === db.current}>
        {#if editing === s.id}
          <form onsubmit={(e) => { e.preventDefault(); rename(s.id); }}>
            <input bind:value={editName} aria-label="Nombre de la sesión" />
            <button class="btn btn-primary small" type="submit">Guardar</button>
          </form>
        {:else if confirmDel === s.id}
          <div class="confirm">
            <span>¿Borrar "{s.name}" y sus tiempos?</span>
            <button class="danger" onclick={() => del(s.id)}>Borrar</button>
            <button onclick={() => (confirmDel = null)}>No</button>
          </div>
        {:else}
          <button class="pick" onclick={() => choose(s.id)}>{s.name}<small>{puzzleName(s.puzzle)}</small></button>
          <button class="ic" aria-label="Renombrar" onclick={() => { editing = s.id; editName = s.name; }}>
            <svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
          </button>
          <button class="ic" aria-label="Borrar" onclick={() => (confirmDel = s.id)}>
            <svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
          </button>
        {/if}
      </li>
    {/each}
  </ul>
  <h3 class="nh">Nueva sesión</h3>
  <form class="new" onsubmit={(e) => { e.preventDefault(); create(); }}>
    <input bind:value={name} placeholder="Nombre de la sesión" aria-label="Nombre de la nueva sesión" />
    <button class="btn btn-quiet" type="submit">Crear</button>
  </form>
</Sheet>

<style>
  ul { list-style: none; display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
  li { display: flex; align-items: center; gap: 4px; background: var(--panel-2); border-radius: var(--r-m); min-height: 56px; padding: 0 6px 0 0; }
  li.cur { box-shadow: inset 4px 0 0 var(--ok); }
  .nh { font-size: 15px; font-weight: 700; margin: 4px 0 8px; }
  .pz { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .pz button { min-height: 38px; padding: 0 14px; border-radius: 999px; background: var(--panel-2); font-size: 14px; font-weight: 600; color: var(--ink-2); }
  .pz button.on { background: var(--ink); color: var(--mat-deep); }
  .pick small { display: block; font-size: 12px; font-weight: 500; color: var(--ink-3); }
  .pick { flex: 1; text-align: left; min-height: 56px; padding: 0 16px; font-weight: 650; font-size: 16px; }
  .ic { width: 44px; height: 44px; display: grid; place-items: center; color: var(--ink-2); }
  .ic svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  form { display: flex; gap: 8px; flex: 1; padding: 6px 0 6px 10px; }
  .new { padding: 0; }
  input {
    flex: 1; min-width: 0; min-height: 48px; padding: 0 14px; border-radius: var(--r-s);
    background: var(--mat); border: 1px solid var(--line); color: var(--ink); font: inherit; font-size: 16px;
  }
  .small { min-height: 44px; padding: 0 14px; font-size: 15px; }
  .confirm { flex: 1; display: flex; align-items: center; gap: 6px; padding-left: 14px; font-size: 14px; }
  .confirm span { flex: 1; }
  .confirm button { min-height: 40px; padding: 0 12px; border-radius: var(--r-s); background: var(--panel); font-weight: 600; }
  .confirm .danger { background: var(--bad); color: #fff; }
</style>
