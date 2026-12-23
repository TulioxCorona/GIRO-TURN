<script lang="ts">
  import type { Tip } from '../lib/coach';
  import { intent } from '../lib/intent.svelte';
  import { sTap } from '../lib/sound';
  /** Un consejo con su botón para ir a practicarlo. `here`: ya estás en la pantalla de Fases. */
  let { tip, here = false }: { tip: Tip; here?: boolean } = $props();
  let act = $derived(here && tip.action?.tool === 'phases' ? null : tip.action);
</script>

<section class="tip" style="--ph: var(--ph-{tip.phase})">
  <b>{tip.title}</b>
  <p>{tip.text}</p>
  {#if act}
    <button onclick={() => { sTap(); intent.open(act!.tool, act!.ids); }}>
      {act.label}
      <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
    </button>
  {/if}
</section>

<style>
  .tip { background: var(--panel); border-radius: var(--r-m); padding: 14px 16px; box-shadow: inset 4px 0 0 var(--ph); display: flex; flex-direction: column; gap: 5px; align-items: flex-start; }
  b { font-size: 16px; line-height: 1.25; }
  p { color: var(--ink-2); font-size: 14px; line-height: 1.45; }
  button { margin-top: 6px; min-height: 42px; padding: 0 10px 0 16px; border-radius: 999px; background: var(--ink); color: var(--mat-deep); font-size: 14px; font-weight: 700; display: flex; align-items: center; gap: 3px; }
  svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
</style>
