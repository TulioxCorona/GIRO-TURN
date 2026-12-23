<script lang="ts">
  import { fade } from 'svelte/transition';
  /** Bienvenida de la primera vez: dos caminos, con cubo GAN o solo con el cronómetro. */
  let { onpick }: { onpick: (withCube: boolean) => void } = $props();
  const COLORS = ['U', 'R', 'F', 'D', 'L', 'B', 'F', 'U', 'R'];
</script>

<div class="wel" out:fade|global={{ duration: 260 }}>
  <div class="logo" aria-hidden="true">
    {#each COLORS as c, i}<span style="--c: var(--c-{c}); --d: {120 + i * 55}ms"></span>{/each}
  </div>
  <h1 class="display">Giro</h1>
  <p class="lead">Tu cronómetro de cubo. Sin cuenta, sin anuncios y funciona sin internet.</p>

  <div class="ways">
    <button class="way main" onclick={() => onpick(true)}>
      <b>Tengo un cubo GAN inteligente</b>
      <span>Lo conectamos por Bluetooth: la mezcla se guía sola, el tiempo se detiene solo y ves tus fases.</span>
    </button>
    <button class="way" onclick={() => onpick(false)}>
      <b>Usaré un cubo normal</b>
      <span>Cronómetro tocando la pantalla, dibujo de la mezcla y tus estadísticas. Puedes conectar un cubo después.</span>
    </button>
  </div>
</div>

<style>
  .wel {
    position: fixed; inset: 0; z-index: 50;
    background: var(--mat);
    padding: calc(var(--safe-t) + 64px) 24px calc(var(--safe-b) + 24px);
    display: flex; flex-direction: column;
    animation: fade .3s ease-out;
  }
  @keyframes fade { from { opacity: 0; } }
  .logo { display: grid; grid-template-columns: repeat(3, 30px); gap: 5px; padding: 7px; background: #0d1217; border-radius: 13px; width: max-content; transform: rotate(-6deg); }
  .logo span { width: 30px; height: 30px; border-radius: 7px; background: var(--c); animation: pop .35s var(--d) both cubic-bezier(.3, 1.6, .5, 1); }
  @keyframes pop { from { transform: scale(.3); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .logo span, .wel { animation: none; } }
  h1 { font-size: 56px; margin-top: 28px; line-height: 1; }
  .lead { color: var(--ink-2); font-size: 17px; line-height: 1.45; margin-top: 10px; max-width: 30ch; }
  .ways { margin-top: auto; display: flex; flex-direction: column; gap: 10px; }
  .way { text-align: left; padding: 16px 18px; border-radius: var(--r-m); background: var(--panel); display: flex; flex-direction: column; gap: 5px; }
  .way:active { background: var(--panel-2); }
  .way b { font-size: 17px; }
  .way span { color: var(--ink-2); font-size: 14px; line-height: 1.4; }
  .way.main { background: var(--ok); }
  .way.main span { color: rgba(255, 255, 255, .88); }
  .way.main b { color: #fff; }
  @media (orientation: landscape) and (max-height: 620px) {
    .wel { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1fr); grid-template-rows: 1fr auto auto 1fr; column-gap: 28px; overflow-y: auto; padding: calc(var(--safe-t) + 16px) calc(var(--safe-r) + 24px) calc(var(--safe-b) + 16px) calc(var(--safe-l) + 24px); }
    .logo { align-self: end; }
    h1 { margin-top: 18px; font-size: 44px; }
    .ways { grid-column: 2; grid-row: 1 / -1; margin: 0; align-self: center; }
  }
</style>
