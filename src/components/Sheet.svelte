<script lang="ts">
  import type { Snippet } from 'svelte';
  let { open, onclose, title, children }: { open: boolean; onclose: () => void; title: string; children: Snippet } = $props();
</script>

{#if open}
  <div class="scrim" onclick={onclose} role="presentation"></div>
  <section class="sheet" role="dialog" aria-label={title}>
    <div class="grab"></div>
    <header>
      <h2 class="display">{title}</h2>
      <button class="close" onclick={onclose} aria-label="Cerrar">
        <svg viewBox="0 0 24 24" width="22" height="22"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
      </button>
    </header>
    <div class="body">{@render children()}</div>
  </section>
{/if}

<style>
  .scrim { position: fixed; inset: 0; background: var(--scrim); z-index: 20; animation: fade .18s ease-out; }
  .sheet {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 21;
    max-height: 82vh; display: flex; flex-direction: column;
    background: var(--panel);
    border-radius: var(--r-l) var(--r-l) 0 0;
    padding: 8px 0 calc(16px + var(--safe-b));
    animation: rise .22s cubic-bezier(.2,.8,.2,1);
  }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--line); margin: 0 auto 8px; }
  header { display: flex; align-items: center; padding: 4px 12px 12px 22px; }
  h2 { font-size: 22px; flex: 1; }
  .close { width: 48px; height: 48px; display: grid; place-items: center; color: var(--ink-2); border-radius: 50%; }
  .body { overflow-y: auto; padding: 0 22px; }
  @keyframes rise { from { transform: translateY(100%); } }
  @keyframes fade { from { opacity: 0; } }
  @media (orientation: landscape) and (max-height: 620px) {
    .sheet { max-width: 640px; margin-inline: auto; max-height: 94%; }
  }
</style>
