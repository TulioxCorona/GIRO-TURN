<script lang="ts">
  import { onMount } from 'svelte';
  import { Cube3D, frameFor } from '../lib/cube3d';
  import { currentView } from '../lib/view';
  import { stepsOf, partial, apply } from '../lib/algplay';
  import { shownIn } from '../lib/notation';
  import { turnClick } from '../lib/sound';
  import { settings } from '../lib/settings.svelte';
  import type { Face } from '../lib/cube-state';

  /** Animación de una solución (cruz o par de F2L) desde un estado, sosteniendo el cubo como se indica. */
  let { start, moves, hold, below = false }: { start: string; moves: string[]; hold: { top: Face; front: Face }; below?: boolean } = $props();

  const steps = stepsOf(moves.join(' '));
  const states = [start];
  for (const s of steps) states.push(apply(states[states.length - 1], s));

  const STEP = 520, ANIM = 330;
  let host: HTMLDivElement;
  let view: Cube3D;
  let i = $state(0);
  let playing = $state(false);
  let t0 = 0;

  function draw(e = 0) {
    if (!view) return;
    if (playing && i < steps.length && e > 0) { const p = partial(steps[i], e); view.renderPose(states[i], p.turning, undefined, p.orient); }
    else view.renderPose(states[i], [], undefined, undefined);
  }
  function play() { if (i >= steps.length) i = 0; playing = true; t0 = performance.now(); if (settings.v.replaySound) turnClick(); }
  function stepTo(k: number) { playing = false; i = Math.max(0, Math.min(steps.length, k)); draw(); }

  onMount(() => {
    view = new Cube3D({ manual: true, preserve: true });
    view.setFixedView({ frame: frameFor(hold.top, hold.front), adjust: currentView().adjust });
    if (below) view.turnView('v', -50); // desde abajo, para que se vea la cruz
    host.appendChild(view.canvas);
    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (view.stepView(now)) draw();
      if (!playing) return;
      const e = Math.min(1, (now - t0) / ANIM);
      draw(1 - Math.pow(1 - e, 3));
      if (now - t0 >= STEP) {
        i++; t0 = now;
        if (i >= steps.length) { playing = false; draw(); }
        else if (settings.v.replaySound) turnClick(steps[i].token.includes('2'));
      }
    };
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => requestAnimationFrame(() => { view.resize(); draw(); }));
    ro.observe(host);
    setTimeout(play, 500);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); view.dispose(); };
  });
</script>

<div class="cp">
  <div class="stage" bind:this={host}></div>
  <div class="toks">
    {#each steps as s, k}
      <button class="tok" class:done={k < i} class:cur={k === i && playing} onclick={() => stepTo(k)}>{shownIn(s.token, hold.top, hold.front)}</button>
    {/each}
  </div>
  <div class="ctl">
    <button class="nav" onclick={() => stepTo(i - 1)} aria-label="Paso anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg></button>
    <button class="playb" onclick={() => (playing ? (playing = false) : play())} aria-label={playing ? 'Pausar' : 'Reproducir'}>
      {#if playing}<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
      {:else}<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" /></svg>{/if}
    </button>
    <button class="nav" onclick={() => stepTo(i + 1)} aria-label="Paso siguiente"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg></button>
  </div>
</div>

<style>
  .cp { display: flex; flex-direction: column; gap: 10px; }
  .stage { height: 240px; background: var(--mat); border-radius: var(--r-m); overflow: hidden; }
  .stage :global(canvas) { width: 100%; height: 100%; display: block; }
  .toks { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; }
  .tok { min-width: 36px; height: 34px; padding: 0 6px; border-radius: 8px; background: var(--panel-2); font-weight: 750; font-size: 15px; color: var(--ink-2); }
  .tok.done { color: var(--ink-3); background: transparent; }
  .tok.cur { background: var(--ink); color: var(--mat-deep); }
  .ctl { display: flex; align-items: center; justify-content: center; gap: 14px; }
  .nav { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; color: var(--ink-2); }
  .nav svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .playb { width: 52px; height: 52px; border-radius: 50%; background: var(--ink); color: var(--mat-deep); display: grid; place-items: center; }
  .playb svg { width: 22px; height: 22px; fill: currentColor; }
</style>
