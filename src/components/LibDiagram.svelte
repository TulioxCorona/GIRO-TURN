<script lang="ts">
  import OllDiagram from './OllDiagram.svelte';
  import { ollOf, arrowsOf } from '../lib/diagrams';
  import type { Diagram } from '../lib/library';
  import { toCubeFace } from '../lib/notation';
  import { settings } from '../lib/settings.svelte';
  let topC = $derived((settings.v.top, `var(--c-${toCubeFace('U')})`));

  let { d, size = 64 }: { d: Diagram; size?: number } = $props();

  // ---------- Cuadrícula NxN con flechas ----------
  function gridGeom(n: number) {
    const W = 100, pad = 4, gap = n > 4 ? 1.5 : 2.5;
    const c = (W - pad * 2 - gap * (n - 1)) / n;
    const at = (i: number) => ({ x: pad + (i % n) * (c + gap), y: pad + Math.floor(i / n) * (c + gap), c });
    const mid = (i: number) => { const p = at(i); return { x: p.x + c / 2, y: p.y + c / 2 }; };
    return { W, at, mid, cells: Array.from({ length: n * n }, (_, i) => i) };
  }
  // Flecha con punta, de a hacia b, acortada para no tapar las celdas
  function arrow(a: { x: number; y: number }, b: { x: number; y: number }, shorten = 9) {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L;
    const s = { x: a.x + ux * shorten, y: a.y + uy * shorten }, e = { x: b.x - ux * shorten, y: b.y - uy * shorten };
    const h = 6, w = 4;
    const head = `${e.x},${e.y} ${e.x - ux * h - uy * w},${e.y - uy * h + ux * w} ${e.x - ux * h + uy * w},${e.y - uy * h - ux * w}`;
    return { line: `M${s.x},${s.y} L${e.x - ux * h * 0.6},${e.y - uy * h * 0.6}`, head };
  }

  // 3x3 con flechas (PLL) o 2x2 (PBL)
  let pll = $derived(d.kind === 'pll' ? arrowsOf(d.alg) : []);
  let pbl = $derived(d.kind === 'pbl' ? { top: arrowsOf(d.alg, 1), bottom: arrowsOf(d.alg, -1) } : null);
  // Celdas de esquina de un 3x3 → posición en 2x2
  const corner2 = (i: number) => ({ 0: 0, 2: 1, 6: 2, 8: 3 } as Record<number, number>)[i];

  // 2x2 desde arriba (orientación) a partir del patrón de 3x3
  let o2 = $derived(d.kind === 'oll2' ? ollOf(d.alg) : null);

  // Pyraminx: 9 triángulos de una cara (filas 1, 3, 5)
  const tri = (() => {
    const out: { pts: string; c: { x: number; y: number } }[] = [];
    const H = 86, top = 8, left = 50;
    const p = (r: number, k: number) => ({ x: left + (k - r / 2) * (100 / 3) * 0.92, y: top + r * (H / 3) });
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k <= r; k++) {
        const a = p(r, k), b = p(r + 1, k), c = p(r + 1, k + 1);
        out.push({ pts: `${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y}`, c: { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 } });
        if (k < r) {
          const e = p(r, k + 1);
          out.push({ pts: `${a.x},${a.y} ${c.x},${c.y} ${e.x},${e.y}`, c: { x: (a.x + c.x + e.x) / 3, y: (a.y + c.y + e.y) / 3 } });
        }
      }
    }
    return out;
  })();

  // Megaminx: cara de arriba (pentágono con centro, 5 aristas y 5 esquinas)
  const minx = (() => {
    const cx = 50, cy = 52, R = 46, r = 20;
    const pt = (rad: number, k: number) => ({ x: cx + rad * Math.sin((k * 2 * Math.PI) / 5), y: cy - rad * Math.cos((k * 2 * Math.PI) / 5) });
    const inner = [0, 1, 2, 3, 4].map((k) => pt(r, k + 0.5));
    const outer = [0, 1, 2, 3, 4].map((k) => pt(R, k));
    const mid = [0, 1, 2, 3, 4].map((k) => pt(R * 0.81, k + 0.5));
    const edges = [0, 1, 2, 3, 4].map((k) => {
      const a = inner[(k + 4) % 5], b = inner[k];
      const m1 = pt(R * 0.62, k - 0.18), m2 = pt(R * 0.62, k + 0.18);
      return `${a.x},${a.y} ${b.x},${b.y} ${mid[k].x},${mid[k].y}`.replace(/.*/, `${a.x},${a.y} ${m1.x},${m1.y} ${m2.x},${m2.y} ${b.x},${b.y}`);
    });
    const corners = [0, 1, 2, 3, 4].map((k) => {
      const a = inner[k], m1 = pt(R * 0.62, k + 0.18), m2 = pt(R * 0.62, k + 1 - 0.18);
      return `${a.x},${a.y} ${m1.x},${m1.y} ${outer[(k + 1) % 5].x},${outer[(k + 1) % 5].y} ${m2.x},${m2.y}`;
    });
    const edgeC = [0, 1, 2, 3, 4].map((k) => pt(R * 0.5, k));
    const cornerC = [0, 1, 2, 3, 4].map((k) => pt(R * 0.68, k + 0.5));
    return { center: inner.map((p) => `${p.x},${p.y}`).join(' '), edges, corners, edgeC, cornerC, outline: outer.map((p) => `${p.x},${p.y}`).join(' ') };
  })();
</script>

{#if d.kind === 'oll'}
  <OllDiagram pattern={ollOf(d.alg)} {size} />
{:else if d.kind === 'pll' || d.kind === 'grid'}
  {@const n = d.kind === 'pll' ? 3 : d.n}
  {@const g = gridGeom(n)}
  <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style="--top-c: {topC}">
    {#each g.cells as i}
      {@const p = g.at(i)}
      <rect x={p.x} y={p.y} width={p.c} height={p.c} rx={n > 4 ? 1.5 : 3}
        class={d.kind === 'grid' ? (d.mark.includes(i) ? (d.flip ? 'flip' : 'mark') : 'top') : 'top'} />
    {/each}
    {#each d.kind === 'pll' ? pll : d.swap ?? [] as [a, b]}
      {@const ar = arrow(g.mid(a), g.mid(b), n > 4 ? 5 : 8)}
      <path d={ar.line} class="arr" /><polygon points={ar.head} class="arrh" />
      {#if d.kind === 'grid'}
        {@const back = arrow(g.mid(b), g.mid(a), n > 4 ? 5 : 8)}
        <path d={back.line} class="arr" /><polygon points={back.head} class="arrh" />
      {/if}
    {/each}
  </svg>
{:else if d.kind === 'oll2' && o2}
  <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style="--top-c: {topC}">
    {#each [0, 2, 6, 8] as i, k}
      <rect x={16 + (k % 2) * 35} y={16 + Math.floor(k / 2) * 35} width="33" height="33" rx="4" class={o2[i] ? 'on' : 'top'} />
    {/each}
    {#each [[9, 'b0'], [11, 'b1'], [12, 'r0'], [14, 'r1'], [15, 't1'], [17, 't0'], [18, 'l0'], [20, 'l1']] as [idx, pos]}
      {#if o2[idx as number]}
        {@const k = +String(pos)[1]}
        {@const side = String(pos)[0]}
        <rect class="on"
          x={side === 'b' || side === 't' ? 16 + k * 35 : side === 'r' ? 87 : 4}
          y={side === 'b' ? 87 : side === 't' ? 4 : side === 'r' ? 16 + (1 - k) * 35 : 16 + k * 35}
          width={side === 'b' || side === 't' ? 33 : 9} height={side === 'b' || side === 't' ? 9 : 33} rx="2" />
      {/if}
    {/each}
  </svg>
{:else if d.kind === 'pbl' && pbl}
  <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style="--top-c: {topC}">
    {#each [{ y: 0, arr: pbl.top, label: 'Arriba' }, { y: 52, arr: pbl.bottom, label: 'Abajo' }] as layer}
      {#each [0, 1, 2, 3] as k}
        <rect x={22 + (k % 2) * 28} y={layer.y + 4 + Math.floor(k / 2) * 22} width="26" height="20" rx="3" class="top" />
      {/each}
      {#each layer.arr as [a, b]}
        {@const ca = corner2(a)}
        {@const cb = corner2(b)}
        {#if ca != null && cb != null}
          {@const pa = { x: 35 + (ca % 2) * 28, y: layer.y + 14 + Math.floor(ca / 2) * 22 }}
          {@const pb = { x: 35 + (cb % 2) * 28, y: layer.y + 14 + Math.floor(cb / 2) * 22 }}
          {@const ar = arrow(pa, pb, 6)}
          <path d={ar.line} class="arr" /><polygon points={ar.head} class="arrh" />
        {/if}
      {/each}
    {/each}
  </svg>
{:else if d.kind === 'pyra'}
  <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style="--top-c: {topC}">
    {#each tri as t, i}
      <polygon points={t.pts} class={d.mark.includes(i) ? 'mark' : 'top'} />
    {/each}
    {#each d.arrows ?? [] as [a, b]}
      {@const ar = arrow(tri[a].c, tri[b].c, 7)}
      <path d={ar.line} class="arr" /><polygon points={ar.head} class="arrh" />
    {/each}
  </svg>
{:else if d.kind === 'minx'}
  <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style="--top-c: {topC}">
    <polygon points={minx.outline} class="base" />
    <polygon points={minx.center} class={d.mark.includes('center') ? 'on' : 'top'} />
    {#each minx.edges as e}<polygon points={e} class={d.mark.includes('edges') ? (d.cycle === 'edges' ? 'mark' : 'on') : 'top'} />{/each}
    {#each minx.corners as c}<polygon points={c} class={d.mark.includes('corners') ? (d.cycle === 'corners' ? 'mark' : 'on') : 'top'} />{/each}
    {#if d.cycle}
      {@const pts = d.cycle === 'edges' ? minx.edgeC : minx.cornerC}
      {#each [[0, 1], [1, 3], [3, 0]] as [a, b]}
        {@const ar = arrow(pts[a], pts[b], 6)}
        <path d={ar.line} class="arr" /><polygon points={ar.head} class="arrh" />
      {/each}
    {/if}
  </svg>
{/if}

<style>
  svg { display: block; flex: 0 0 auto; }
  .top { fill: var(--panel-2); }
  .base { fill: var(--line); }
  .on { fill: var(--top-c, var(--c-D)); }
  .mark { fill: var(--ph-cross); }
  .flip { fill: var(--ph-f2l); }
  polygon.top, polygon.on, polygon.mark { stroke: var(--panel); stroke-width: 1.2; stroke-linejoin: round; }
  .arr { stroke: var(--ink); stroke-width: 2.6; fill: none; stroke-linecap: round; }
  .arrh { fill: var(--ink); }
</style>
