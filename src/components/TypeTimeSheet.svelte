<script lang="ts">
  import Sheet from './Sheet.svelte';
  import { timer } from '../lib/timer.svelte';
  import { sTap } from '../lib/sound';
  import type { Penalty } from '../lib/stats';

  /** Escribir un tiempo de otro cronómetro: solo dígitos, como en un cronómetro de competencia. */
  let { open, onclose }: { open: boolean; onclose: () => void } = $props();
  let digits = $state('');
  let penalty = $state<Penalty>('ok');

  // "1234" → 12.34 s; "12345" → 1:23.45
  let ms = $derived.by(() => {
    const d = digits.padStart(5, '0');
    const cs = +d.slice(-2), s = +d.slice(-4, -2), m = +d.slice(0, -4);
    return (m * 60 + s) * 1000 + cs * 10;
  });
  let shownTime = $derived.by(() => {
    const d = digits.padStart(3, '0');
    const cs = d.slice(-2), rest = d.slice(0, -2);
    if (rest.length <= 2) return `${+rest}.${cs}`;
    return `${+rest.slice(0, -2)}:${rest.slice(-2)}.${cs}`;
  });
  let valid = $derived(digits.length > 0 && ms > 0 && +digits.padStart(4, '0').slice(-4, -2) < 60);

  function key(k: string) {
    sTap();
    if (k === 'del') digits = digits.slice(0, -1);
    else if (digits.length < 6 && !(digits === '' && k === '0')) digits += k;
  }
  async function save() {
    if (!valid) return;
    await timer.addTyped(ms, penalty);
    digits = ''; penalty = 'ok';
    onclose();
  }
</script>

<Sheet {open} {onclose} title="Escribir un tiempo">
  <p class="sub">Para tiempos de otro cronómetro. Se guarda con la mezcla actual.</p>
  <div class="disp display num" class:empty={!digits}>{shownTime}</div>
  <div class="pen" role="group" aria-label="Penalización">
    <button class:on={penalty === 'ok'} onclick={() => (penalty = 'ok')}>Sin penalización</button>
    <button class:on={penalty === '+2'} onclick={() => (penalty = '+2')}>+2</button>
    <button class:on={penalty === 'dnf'} onclick={() => (penalty = 'dnf')}>DNF</button>
  </div>
  <div class="pad">
    {#each ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as k}
      {#if k === ''}<span></span>
      {:else}<button class="num" onclick={() => key(k)} aria-label={k === 'del' ? 'Borrar un dígito' : k}>
        {#if k === 'del'}<svg viewBox="0 0 24 24"><path d="M9 6h11v12H9l-5-6zM12 9.5l5 5M17 9.5l-5 5" /></svg>{:else}{k}{/if}
      </button>{/if}
    {/each}
  </div>
  <button class="save" disabled={!valid} onclick={save}>Guardar tiempo</button>
</Sheet>

<style>
  .sub { color: var(--ink-2); font-size: 14px; margin-bottom: 10px; }
  .disp { font-size: 56px; text-align: center; line-height: 1.1; padding: 6px 0 12px; }
  .disp.empty { color: var(--ink-3); }
  .pen { display: flex; gap: 6px; margin-bottom: 12px; }
  .pen button { flex: 1; min-height: 40px; border-radius: 999px; background: var(--panel-2); font-size: 13px; font-weight: 600; color: var(--ink-2); }
  .pen button:first-child { flex: 2; }
  .pen button.on { background: var(--ink); color: var(--mat-deep); }
  .pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .pad button { min-height: 54px; border-radius: var(--r-m); background: var(--panel-2); font-size: 24px; font-weight: 650; display: grid; place-items: center; }
  .pad button:active { background: var(--panel); }
  .pad svg { width: 26px; height: 26px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
  .save { width: 100%; min-height: 52px; margin-top: 12px; border-radius: var(--r-m); background: var(--ok); color: #fff; font-weight: 700; font-size: 16px; }
  .save:disabled { opacity: .35; }
</style>
