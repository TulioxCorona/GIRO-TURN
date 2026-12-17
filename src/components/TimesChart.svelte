<script lang="ts">
  import { fmt, rolling } from '../lib/stats';

  let { times }: { times: number[] } = $props();

  const W = 340, H = 150, PL = 40, PR = 8, PT = 10, PB = 18;
  let pts = $derived(times.slice(-100));
  let ao = $derived(rolling(pts, 5));
  let finite = $derived(pts.filter((t) => t !== Infinity));
  let lo = $derived(finite.length ? Math.min(...finite) : 0);
  let hi = $derived(finite.length ? Math.max(...finite) : 1);
  let pad = $derived(Math.max(500, (hi - lo) * 0.12));
  let y0 = $derived(Math.max(0, lo - pad));
  let y1 = $derived(hi + pad);
  const x = (i: number, n: number) => PL + (n <= 1 ? (W - PL - PR) / 2 : (i / (n - 1)) * (W - PL - PR));
  const y = (v: number, a: number, b: number) => PT + (1 - (v - a) / (b - a)) * (H - PT - PB);

  let ticks = $derived([y0 + (y1 - y0) * 0.15, (y0 + y1) / 2, y1 - (y1 - y0) * 0.15]);
  let line = $derived(
    ao.map((v, i) => (v == null || v === Infinity ? null : `${x(i, pts.length).toFixed(1)},${y(v, y0, y1).toFixed(1)}`))
      .reduce((acc: string, p, i, arr) => (p ? acc + (acc && arr[i - 1] ? ' L' : ' M') + p : acc), '')
  );

  let sel = $state<number | null>(null);
  function pick(e: PointerEvent) {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const n = pts.length;
    if (!n) return;
    sel = Math.max(0, Math.min(n - 1, Math.round(((px - PL) / (W - PL - PR)) * (n - 1))));
  }
</script>

{#if pts.length >= 2}
  <figure>
    <div class="legend">
      <span><i class="dot"></i>Cada resolución</span>
      <span><i class="ln"></i>Ao5</span>
      {#if sel != null}
        <span class="sel num">#{times.length - pts.length + sel + 1}: {fmt(pts[sel])}{ao[sel] != null ? `, Ao5 ${fmt(ao[sel])}` : ''}</span>
      {/if}
    </div>
    <svg viewBox="0 0 {W} {H}" onpointerdown={pick} onpointermove={(e) => e.buttons && pick(e)} role="img" aria-label="Gráfica de tiempos">
      {#each ticks as t}
        <line x1={PL} x2={W - PR} y1={y(t, y0, y1)} y2={y(t, y0, y1)} class="grid" />
        <text x={PL - 6} y={y(t, y0, y1) + 4} class="tick">{fmt(t, 1)}</text>
      {/each}
      {#each pts as t, i}
        {#if t !== Infinity}
          <circle cx={x(i, pts.length)} cy={y(t, y0, y1)} r={sel === i ? 5 : 3} class="pt" class:on={sel === i} />
        {:else}
          <text x={x(i, pts.length)} y={PT + 8} class="dnf">×</text>
        {/if}
      {/each}
      <path d={line} class="ao" />
      {#if sel != null}<line x1={x(sel, pts.length)} x2={x(sel, pts.length)} y1={PT} y2={H - PB} class="cross" />{/if}
    </svg>
  </figure>
{/if}

<style>
  figure { margin: 0; }
  .legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 13px; color: var(--ink-2); padding: 0 2px 6px; min-height: 24px; align-items: center; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ink-2); }
  .ln { width: 14px; height: 2px; border-radius: 1px; background: var(--c-B); }
  .sel { margin-left: auto; color: var(--ink); font-weight: 650; }
  svg { width: 100%; height: auto; display: block; touch-action: pan-y; }
  .grid { stroke: var(--line); stroke-width: 1; opacity: .6; }
  .tick { fill: var(--ink-3); font-size: 10px; text-anchor: end; font-variant-numeric: tabular-nums; }
  .pt { fill: var(--ink-2); stroke: var(--panel); stroke-width: 2; }
  .pt.on { fill: var(--ink); }
  .ao { fill: none; stroke: var(--c-B); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .cross { stroke: var(--ink-3); stroke-width: 1; stroke-dasharray: 3 3; }
  .dnf { fill: var(--bad); font-size: 11px; text-anchor: middle; }
</style>
