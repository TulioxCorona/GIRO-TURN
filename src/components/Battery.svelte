<script lang="ts">
  let { level }: { level: number | null } = $props();
  let bars = $derived(level == null ? 0 : Math.max(1, Math.ceil(level / 20)));
  let tone = $derived(level == null ? 'var(--ink-3)' : level <= 15 ? 'var(--bad)' : level <= 35 ? 'var(--warn)' : 'var(--ink)');
</script>

<span class="bat" style="--tone: {tone}" aria-label={level == null ? 'Batería desconocida' : `Batería ${level}%`}>
  <span class="cells">
    {#each [0, 1, 2, 3, 4] as i}
      <i class:on={i < bars}></i>
    {/each}
  </span>
  <span class="pct num">{level == null ? '—' : level + '%'}</span>
</span>

<style>
  .bat { display: inline-flex; align-items: center; gap: 7px; color: var(--tone); }
  .cells { display: inline-flex; gap: 2px; }
  i { width: 4px; height: 12px; border-radius: 1.5px; background: var(--panel-2); }
  i.on { background: var(--tone); }
  .pct { font-size: 14px; font-weight: 600; }
</style>
