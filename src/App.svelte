<script lang="ts">
  import { glide } from './lib/glide';
  import { swipe } from './lib/swipe';
  import AlgEditor from './components/AlgEditor.svelte';
  import { algEdit } from './lib/algedit.svelte';
  import { whenIdle } from './lib/idle';
  import { reschedule } from './lib/reminder';
  // Cada resolución nueva reprograma el recordatorio (si hoy ya cumpliste la meta, se quita el de hoy)
  $effect(() => { db.todayCount; reschedule(); });
  import { onMount } from 'svelte';
  import CubeView from './components/CubeView.svelte';
  import MoveTicker from './components/MoveTicker.svelte';
  import Battery from './components/Battery.svelte';
  import ScanSheet from './components/ScanSheet.svelte';
  import DetailsSheet from './components/DetailsSheet.svelte';
  import TimerScreen from './components/TimerScreen.svelte';
  import StatsScreen from './components/StatsScreen.svelte';
  import SettingsSheet from './components/SettingsSheet.svelte';
  import LibraryScreen from './components/LibraryScreen.svelte';
  import HomeScreen from './components/HomeScreen.svelte';
  import Welcome from './components/Welcome.svelte';
  import { cube } from './lib/cube.svelte';
  import { timer } from './lib/timer.svelte';
  import { db } from './lib/db.svelte';
  import { settings } from './lib/settings.svelte';
  import { App as CapApp } from '@capacitor/app';
  import { KeepAwake } from '@capacitor-community/keep-awake';
  import { isNative } from './lib/ble';
  import { toast } from './lib/toast.svelte';
  import { intent } from './lib/intent.svelte';
  import { untrack } from 'svelte';
  import { getView } from './lib/view';
  import { applyTheme } from './lib/theme';
  import { sTab, sTap, sConnected } from './lib/sound';

  applyTheme(settings.v.theme);
  // La pantalla entra desde el lado hacia el que cambias de pestaña
  const ORDER: Tab[] = ['inicio', 'cubo', 'timer', 'stats', 'algs'];
  let dir = $state(1);
  function go(t: Tab) { if (tab !== t) { sTab(); dir = ORDER.indexOf(t) >= ORDER.indexOf(tab) ? 1 : -1; } tab = t; }

  // Deslizar de lado cambia de pestaña, menos con el tiempo corriendo
  const near = (d: 1 | -1) => ORDER[ORDER.indexOf(tab) + d];
  let appEl: HTMLDivElement;
  const swiping = {
    allowed: () => !welcome && !(tab === 'timer' && timer.busy),
    has: (d: 1 | -1) => !!near(d),
    go: (d: 1 | -1) => { const t = near(d); if (t) go(t); },
    pane: () => appEl.querySelector<HTMLElement>(':scope > .pane:not(.hidden)'),
    claim: () => timer.abortPress(),
  };

  // Un consejo pidió abrir una herramienta: se cambia a su pestaña y ella la abre
  $effect(() => { const p = intent.pending; if (p) untrack(() => go(p.tool === 'phases' ? 'stats' : 'algs')); });

  // Sonido al quedar conectado
  let prevStatus = cube.status;
  $effect(() => {
    const st = cube.status;
    if (st === 'connected' && prevStatus !== 'connected') sConnected();
    prevStatus = st;
  });

  type Tab = 'inicio' | 'cubo' | 'timer' | 'stats' | 'algs';
  let tab = $state<Tab>('inicio');
  let welcome = $state(!localStorage.getItem('giro.welcomed'));
  function picked(withCube: boolean) {
    localStorage.setItem('giro.welcomed', '1');
    welcome = false;
    if (withCube) { tab = 'cubo'; scanOpen = true; } else tab = 'timer';
  }
  let settingsOpen = $state(false);

  $effect(() => {
    if (!isNative) return;
    const on = cube.status === 'connected' && settings.v.keepAwake;
    (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep()).catch(() => {});
  });

  let view: CubeView;
  let scanOpen = $state(false);
  let detailsOpen = $state(false);

  const live = $derived(cube.status === 'connected' || cube.status === 'demo' || cube.status === 'reconnecting');

  const statusText = $derived(
    cube.status === 'connected' ? 'Conectado'
    : cube.status === 'reconnecting' ? 'Reconectando…'
    : cube.status === 'connecting' ? 'Conectando…'
    : cube.status === 'demo' ? 'Modo de prueba'
    : 'Sin cubo'
  );

  const say = (t: string) => toast.say(t);

  async function solved() { await cube.markSolved(); getView().resetSlice(); timer.resync(); say('Listo: el cubo quedó marcado como resuelto'); }
  function align() { view.align(); say('Orientación alineada: blanco arriba, verde al frente'); }
  function toggleGyro() {
    cube.setGyro(!cube.gyroOn);
  }

  onMount(() => {
    // Toque suave en los botones principales de toda la app
    const click = (e: Event) => { if ((e.target as HTMLElement).closest('.btn, .tool, .pen button, .play, .speed')) sTap(); };
    document.addEventListener('click', click);
    cube.demoSource = () => (timer.phase === 'scrambling' ? timer.scramble : '');
    db.load().then(() => { timer.init(); reschedule(); });
    cube.autoConnect();
    // El cubo 3D se prepara cuando la app ya respondió, para que la pestaña Cubo abra sin espera
    whenIdle(() => getView(), 1800, 4000);
    // Botón atrás de Android: primero cierra lo que esté abierto.
    const sub = CapApp.addListener('backButton', () => {
      if (algEdit.open) algEdit.close();
      else if (scanOpen) scanOpen = false;
      else if (detailsOpen) detailsOpen = false;
      else if (settingsOpen) settingsOpen = false;
      else if (tab !== 'inicio') tab = 'inicio';
      else CapApp.minimizeApp();
    });
    const res = CapApp.addListener('resume', () => { cube.autoConnect(); reschedule(); });
    return () => { sub.then((h) => h.remove()); res.then((h) => h.remove()); };
  });
</script>

<div class="app" style="--dir: {dir}" bind:this={appEl} use:swipe={swiping}>
  <header>
    <button class="who" onclick={() => live && (detailsOpen = true)} disabled={!live}>
      <span class="dot" data-s={cube.status}></span>
      <span class="who-text">
        <strong>{live ? cube.deviceName : 'Giro'}</strong>
        <small>{statusText}</small>
      </span>
    </button>
    <div class="right">
      {#if live}<Battery level={cube.battery} />{/if}
      <button class="gear" aria-label="Ajustes" onclick={() => (settingsOpen = true)}>
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
      </button>
    </div>
  </header>

  <section class="pane cubo" class:hidden={tab !== 'cubo'}>
  <main class="stage" class:dim={cube.status === 'reconnecting'}>
    <CubeView bind:this={view} active={tab === 'cubo'} turns />
  </main>

  <footer>
    {#if live}
      <MoveTicker />
      <div class="tools">
        <button class="tool" onclick={solved}>
          <svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7" /></svg>
          <span>Marcar resuelto</span>
        </button>
        <button class="tool" onclick={align} disabled={!cube.gyroOn || cube.status === 'demo'}>
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5" /><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /></svg>
          <span>Alinear</span>
        </button>
        <button class="tool" class:off={!cube.gyroOn} onclick={toggleGyro} aria-pressed={cube.gyroOn}>
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2" /><ellipse cx="12" cy="12" rx="9" ry="4" /><ellipse cx="12" cy="12" rx="4" ry="9" /></svg>
          <span>Giroscopio</span>
        </button>
      </div>
    {:else}
      <div class="intro">
        <h1 class="display">
          {cube.status === 'connecting' ? 'Conectando con tu cubo' : 'Conecta tu cubo'}
        </h1>
        <p>
          {#if cube.message}{cube.message}
            {#if cube.lastError}<small class="err">Detalle: {cube.lastError}</small>{/if}
          {:else if cube.saved}Gira una cara para despertarlo y toca conectar.
          {:else}Gira una cara para despertarlo. Lo buscaremos por Bluetooth.{/if}
        </p>
        <div class="cta">
          {#if cube.saved}
            <button class="btn btn-primary" disabled={cube.status === 'connecting'}
              onclick={async () => (await cube.ensureBluetooth()) && cube.connect(cube.saved!.id, cube.saved!.name)}>
              Conectar {cube.saved.name}
            </button>
            <button class="btn btn-quiet" onclick={() => (scanOpen = true)}>Buscar otro cubo</button>
          {:else}
            <button class="btn btn-primary" disabled={cube.status === 'connecting'} onclick={() => (scanOpen = true)}>Buscar cubo</button>
          {/if}
          <button class="btn btn-ghost" onclick={() => cube.startDemo()}>Probar sin cubo</button>
        </div>
      </div>
    {/if}
  </footer>
  </section>

  {#if tab === 'inicio'}<section class="pane"><HomeScreen go={(t) => go(t)} active={tab === 'inicio'} /></section>{/if}
  {#if tab === 'timer'}<section class="pane"><TimerScreen /></section>{/if}
  {#if tab === 'stats'}<section class="pane"><StatsScreen /></section>{/if}
  {#if tab === 'algs'}<section class="pane"><LibraryScreen /></section>{/if}

  <nav class="tabs" use:glide={{ kind: 'soft' }}>
    <button class:on={tab === 'inicio'} onclick={() => go('inicio')} aria-current={tab === 'inicio'}>
      <svg viewBox="0 0 24 24"><path d="M4 10.5L12 4l8 6.5V20h-5.5v-6h-5v6H4z" /></svg>
      <span>Inicio</span>
    </button>
    <button class:on={tab === 'cubo'} onclick={() => go('cubo')} aria-current={tab === 'cubo'}>
      <svg viewBox="0 0 24 24"><path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z" /><path d="M4 7.4l8 4.6 8-4.6M12 12v9.2" /></svg>
      <span>Cubo</span>
    </button>
    <button class:on={tab === 'timer'} onclick={() => go('timer')} aria-current={tab === 'timer'}>
      <svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M10 2.5h4M18.5 6l1.5-1.5" /></svg>
      <span>Cronómetro</span>
    </button>
    <button class:on={tab === 'stats'} onclick={() => go('stats')} aria-current={tab === 'stats'}>
      <svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
      <span>Tiempos</span>
    </button>
    <button class:on={tab === 'algs'} onclick={() => go('algs')} aria-current={tab === 'algs'}>
      <svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6" /></svg>
      <span>Algoritmos</span>
    </button>
  </nav>

  {#if toast.text}<div class="toast" role="status">{toast.text}</div>{/if}
</div>

{#if welcome}<Welcome onpick={picked} />{/if}
<AlgEditor />
<ScanSheet open={scanOpen} onclose={() => (scanOpen = false)} />
<DetailsSheet open={detailsOpen} onclose={() => (detailsOpen = false)} />
<SettingsSheet open={settingsOpen} onclose={() => (settingsOpen = false)} onmessage={say} />

<style>
  .app {
    height: 100%;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    padding-top: var(--safe-t);
  }
  header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 22px 0 12px;
    min-height: 64px;
  }
  .who { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: var(--r-m); text-align: left; }
  .who:not(:disabled):active { background: var(--panel); }
  .who:disabled { cursor: default; }
  .who-text { display: flex; flex-direction: column; }
  .who strong { font-stretch: 118%; font-weight: 750; font-size: 18px; }
  .who small { color: var(--ink-2); font-size: 13px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ink-3); }
  .dot[data-s='connected'] { background: var(--ok); box-shadow: 0 0 0 4px rgba(24,179,90,.18); }
  .dot[data-s='demo'] { background: var(--c-B); }
  .dot[data-s='reconnecting'], .dot[data-s='connecting'] { background: var(--warn); animation: blink 1s ease-in-out infinite; }
  @keyframes blink { 50% { opacity: .3; } }

  .pane { position: relative; grid-row: 2; grid-column: 1; min-height: 0; overflow: hidden; animation: pane .26s cubic-bezier(.2, .8, .2, 1); }
  @keyframes pane { from { opacity: 0; transform: translateX(calc(var(--dir, 1) * 22px)); } }
  @media (prefers-reduced-motion: reduce) { .pane { animation: none; } }
  .pane.hidden { animation: none; }
  .pane.cubo { display: grid; grid-template-rows: minmax(0, 1fr) auto; }
  .pane.hidden { visibility: hidden; pointer-events: none; }
  .right { display: flex; align-items: center; gap: 6px; }
  .gear { width: 48px; height: 48px; display: grid; place-items: center; color: var(--ink-2); border-radius: 50%; margin-right: -10px; }
  .gear svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8; }
  .tabs {
    grid-row: 3; display: grid; grid-template-columns: repeat(5, 1fr);
    padding: 6px 4px calc(6px + var(--safe-b));
    border-top: 1px solid rgba(58, 77, 98, .55);
    background: var(--mat-deep);
  }
  .tabs button { min-width: 0; font-size: 11px !important; min-height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: var(--ink-3); font-size: 12px; font-weight: 600; border-radius: var(--r-m); }
  .tabs button.on { color: var(--ink); }
  .tabs button.on svg { stroke: var(--c-D); }
  .tabs svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  .stage { min-height: 0; transition: opacity .3s; }

  /* ----- Horizontal: pestañas en un riel a la izquierda ----- */
  @media (orientation: landscape) and (max-height: 620px) {
    .app {
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
      padding-right: var(--safe-r);
    }
    header { grid-column: 2; grid-row: 1; min-height: 52px; padding-top: 2px; }
    .pane { grid-column: 2; grid-row: 2; }
    .tabs {
      grid-column: 1; grid-row: 1 / span 2;
      grid-template-columns: 1fr; grid-auto-rows: 1fr;
      align-content: center;
      padding: 6px 6px calc(6px + var(--safe-b)) calc(6px + var(--safe-l));
      margin-top: calc(-1 * var(--safe-t));
      padding-top: calc(6px + var(--safe-t));
      border-top: 0; border-right: 1px solid rgba(58, 77, 98, .55);
      width: calc(84px + var(--safe-l));
    }
    .tabs button { min-height: 0; gap: 2px; }
    .pane.cubo { grid-template-rows: none; grid-template-columns: minmax(0, 1fr) minmax(300px, 42%); }
    .pane.cubo footer { justify-content: center; padding: 0 0 calc(10px + var(--safe-b)); overflow-y: auto; }
  }
  .stage.dim { opacity: .45; }

  footer { min-width: 0; padding-bottom: 14px; display: flex; flex-direction: column; gap: 16px; }

  .tools { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 0 16px; }
  .tool {
    min-height: 68px; border-radius: var(--r-m);
    background: var(--panel);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
    font-size: 13px; font-weight: 600;
    transition: transform .08s, background .15s;
  }
  .tool:active { transform: scale(.96); background: var(--panel-2); }
  .tool:disabled { opacity: .4; }
  .tool svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .tool.off { color: var(--ink-3); }

  .intro { padding: 0 22px; display: flex; flex-direction: column; gap: 10px; }
  h1 { font-size: 34px; }
  .err { display: block; margin-top: 6px; font-size: 12px; color: var(--ink-3); user-select: text; -webkit-user-select: text; }
  .intro p { color: var(--ink-2); font-size: 16px; line-height: 1.45; max-width: 34ch; }
  .cta { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
  .cta .btn { width: 100%; }
  .cta .btn:disabled { opacity: .55; }

  .toast {
    position: fixed; left: 16px; right: 16px; bottom: calc(96px + var(--safe-b));
    background: var(--ink); color: var(--mat-deep);
    padding: 14px 18px; border-radius: var(--r-m);
    font-weight: 600; font-size: 15px; line-height: 1.35;
    animation: toast .2s ease-out;
    z-index: 70;
  }
  @keyframes toast { from { transform: translateY(8px); opacity: 0; } }
</style>
