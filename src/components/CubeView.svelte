<script lang="ts">
  import ViewTurns from './ViewTurns.svelte';
  import { getView, alignGyro } from '../lib/view';
  import { cube } from '../lib/cube.svelte';
  import { sToggle } from '../lib/sound';

  /** Solo la vista activa tiene el lienzo; las demás lo sueltan. */
  /** `controls`: muestra el interruptor rápido de giroscopio / girar con el dedo. */
  let { active = true, controls = false, turns = controls }: { active?: boolean; controls?: boolean; turns?: boolean } = $props();
  let free = $derived(!(cube.gyroOn && cube.status === 'connected'));
  function flip() { cube.setGyro(!cube.gyroOn); sToggle(cube.gyroOn); }
  let host: HTMLDivElement;

  $effect(() => {
    if (!active) return;
    const v = getView();
    host.appendChild(v.canvas);
    requestAnimationFrame(() => v.resize());
    return () => { if (v.canvas.parentElement === host) host.removeChild(v.canvas); };
  });

  // Con el giroscopio siguiendo tu mano no se compensan las capas del medio: él ya mide ese giro.
  // (Solo con la vista a la mano: crear el cubo 3D al abrir la app la trababa.)
  $effect(() => { if (active) getView().setCompensate(!(cube.gyroOn && cube.status === 'connected')); });

  // Al apagar el giroscopio (no al cambiar de pantalla) la vista vuelve a la inicial.
  let prevGyro = cube.gyroOn;
  $effect(() => {
    const g = cube.gyroOn;
    if (active && prevGyro && !g) getView().resetOrientation();
    prevGyro = g;
  });

  export function align() { alignGyro(); }

  let dragging = false, px = 0, py = 0;
  // Arrastrar siempre ajusta la vista, también con el giroscopio (para los pequeños ajustes).
  function down(e: PointerEvent) {
    dragging = true; px = e.clientX; py = e.clientY;
    host.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!dragging) return;
    getView().dragBy(e.clientX - px, e.clientY - py);
    px = e.clientX; py = e.clientY;
  }
  function up() { dragging = false; }
  function dbl() {
    if (cube.gyroOn && cube.status === 'connected') alignGyro();
    else { getView().resetAdjust(); getView().resetSlice(); }
  }
</script>

<div class="wrap">
<div
  class="host"
  bind:this={host}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  ondblclick={dbl}
  role="img"
  aria-label="Vista 3D del cubo"
></div>
{#if controls && cube.status === 'connected'}
  <div class="ctl">
    <button class="mode" class:on={!cube.gyroOn} onclick={flip} aria-pressed={!cube.gyroOn}>
      {#if cube.gyroOn}
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2" /><ellipse cx="12" cy="12" rx="9" ry="4" /><ellipse cx="12" cy="12" rx="4" ry="9" /></svg>
        <span>Sigue tu mano</span>
      {:else}
        <svg viewBox="0 0 24 24"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11M12 10V4.5a1.5 1.5 0 0 1 3 0V11M15 10.5V6.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 14.5a1.6 1.6 0 0 1 2.6-1.8L9 15.5V8.5a1.5 1.5 0 0 1 3 0" /></svg>
        <span>Con el dedo</span>
      {/if}
    </button>
  </div>
{/if}
{#if turns}
  <div class="turns"><ViewTurns onturn={(d, g) => getView().turnView(d, g)} /></div>
{/if}
{#if controls}
  <p class="tip">{free ? 'Arrastra para girar. Doble toque para volver a la vista inicial.' : 'Arrastra para un ajuste fino. Doble toque para alinear.'}</p>
{/if}
</div>

<style>
  .wrap { position: relative; width: 100%; height: 100%; }
  .ctl { position: absolute; top: 4px; right: 12px; }
  .mode {
    display: inline-flex; align-items: center; gap: 7px; min-height: 40px; padding: 0 14px 0 11px;
    border-radius: 999px; background: var(--panel); color: var(--ink-2); font-size: 13px; font-weight: 650;
    box-shadow: 0 2px 10px rgba(0,0,0,.18);
  }
  .mode.on { background: var(--ink); color: var(--mat-deep); }
  .mode svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .turns { position: absolute; left: 12px; top: 4px; z-index: 1; }
  .tip { position: absolute; left: 0; right: 0; bottom: 2px; text-align: center; font-size: 12px; color: var(--ink-3); pointer-events: none; }
  .host { width: 100%; height: 100%; touch-action: none; }
  .host :global(canvas.cube3d) { width: 100%; height: 100%; display: block; }
</style>
