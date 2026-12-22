<script lang="ts">
  import { onMount } from 'svelte';
  import { Cube3D } from '../lib/cube3d';
  import { currentView } from '../lib/view';
  import { SOLVED } from '../lib/cube-state';
  import { applyAlg, invertAlg } from '../lib/cfop/engine';
  import { stepsOf, partial, apply } from '../lib/algplay';
  import { turnClick } from '../lib/sound';
  import { settings } from '../lib/settings.svelte';
  import { toCubeFace } from '../lib/notation';
  import * as THREE from 'three';

  /** Animación de un algoritmo de 3x3: empieza en el caso y termina resuelto. */
  let { alg }: { alg: string } = $props();

  const steps = stepsOf(alg);
  const start = applyAlg(SOLVED, invertAlg(alg));
  const raw = [start];
  for (const s of steps) raw.push(apply(raw[raw.length - 1], s));
  // Los estados están escritos con tus caras (U = tu color de arriba): se pintan con tus colores
  // y se dibujan sin girar el marco, así el caso siempre queda arriba, como lo sostienes.
  const paint = (st: string) => st.split('').map((c) => toCubeFace(c)).join('');
  const states = raw.map(paint);

  const STEP = 420, ANIM = 300;
  let host: HTMLDivElement;
  let view: Cube3D;
  let i = $state(0);          // pasos hechos
  let playing = $state(false);
  let speed = $state(1);
  let t0 = 0;

  function draw(e = 0) {
    if (!view) return;
    if (playing && i < steps.length && e > 0) {
      const p = partial(steps[i], e);
      view.renderPose(states[i], p.turning, undefined, p.orient);
    } else view.renderPose(states[i], [], undefined, undefined);
  }

  function play() {
    if (i >= steps.length) i = 0;
    playing = true;
    t0 = performance.now();
    if (settings.v.replaySound) turnClick();
  }
  function stepTo(k: number) { playing = false; i = Math.max(0, Math.min(steps.length, k)); draw(); }

  onMount(() => {
    view = new Cube3D({ manual: true, preserve: true });
    view.setFixedView({ frame: new THREE.Quaternion(), adjust: currentView().adjust });
    host.appendChild(view.canvas);
    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!playing) return;
      const dur = STEP / speed, anim = ANIM / speed;
      const e = Math.min(1, (now - t0) / anim);
      draw(1 - Math.pow(1 - e, 3));
      if (now - t0 >= dur) {
        i++;
        t0 = now;
        if (i >= steps.length) { playing = false; draw(); }
        else if (settings.v.replaySound) turnClick(steps[i].token.includes('2'));
      }
    };
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => requestAnimationFrame(() => { view.resize(); draw(); }));
    ro.observe(host);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); view.dispose(); };
  });
</script>

<div class="cp">
  <div class="stage" bind:this={host}></div>
  <div class="toks">
    {#each steps as s, k}
      <button class="tok" class:done={k < i} class:cur={k === i && playing} onclick={() => stepTo(k)}>{s.token}</button>
    {/each}
  </div>
  <div class="ctl">
    <button class="nav" onclick={() => stepTo(i - 1)} aria-label="Paso anterior">
      <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg>
    </button>
    <button class="playb" onclick={() => (playing ? (playing = false) : play())} aria-label={playing ? 'Pausar' : 'Reproducir'}>
      {#if playing}<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
      {:else}<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" /></svg>{/if}
    </button>
    <button class="nav" onclick={() => stepTo(i + 1)} aria-label="Paso siguiente">
      <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
    </button>
    <button class="speed" onclick={() => (speed = speed === 1 ? 0.5 : speed === 0.5 ? 2 : 1)}>{speed}×</button>
  </div>
</div>

<style>
  .cp { display: flex; flex-direction: column; gap: 10px; }
  .stage { height: 230px; background: var(--mat); border-radius: var(--r-m); overflow: hidden; }
  .stage :global(canvas) { width: 100%; height: 100%; display: block; }
  .toks { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; }
  .tok { min-width: 34px; height: 32px; padding: 0 6px; border-radius: 7px; background: var(--panel); font-weight: 700; font-size: 14px; color: var(--ink-2); }
  .tok.done { color: var(--ink-3); background: transparent; }
  .tok.cur { background: var(--ink); color: var(--mat-deep); }
  .ctl { display: flex; align-items: center; justify-content: center; gap: 12px; }
  .nav { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; color: var(--ink-2); }
  .nav svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .playb { width: 52px; height: 52px; border-radius: 50%; background: var(--ink); color: var(--mat-deep); display: grid; place-items: center; }
  .playb svg { width: 22px; height: 22px; fill: currentColor; }
  .speed { min-width: 52px; min-height: 40px; border-radius: 999px; background: var(--panel); font-weight: 650; font-size: 14px; }
</style>
