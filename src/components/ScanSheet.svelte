<script lang="ts">
  import Sheet from './Sheet.svelte';
  import { scanCubes, isNative, type FoundCube } from '../lib/ble';
  import { cube } from '../lib/cube.svelte';

  let { open, onclose }: { open: boolean; onclose: () => void } = $props();

  let found = $state<FoundCube[]>([]);
  let slow = $state(false);
  let error = $state('');

  $effect(() => {
    if (!open) return;
    found = []; slow = false; error = '';
    let stop: (() => Promise<void>) | null = null;
    let cancelled = false;
    const slowTimer = setTimeout(() => (slow = true), 8000);
    (async () => {
      if (!isNative) { error = 'La búsqueda funciona en la app instalada en Android.'; return; }
      if (!(await cube.ensureBluetooth())) { error = 'Activa el Bluetooth para buscar tu cubo.'; return; }
      try {
        stop = await scanCubes((c) => {
          const i = found.findIndex((f) => f.id === c.id);
          if (i >= 0) found[i] = c; else found = [...found, c];
        });
        if (cancelled) stop();
      } catch (e: any) {
        error = 'Android no dio permiso de Bluetooth. Actívalo en Ajustes > Apps > Giro > Permisos.';
      }
    })();
    return () => { cancelled = true; clearTimeout(slowTimer); stop?.(); };
  });

  function signal(rssi: number) { return rssi > -60 ? 4 : rssi > -72 ? 3 : rssi > -84 ? 2 : 1; }

  async function pick(c: FoundCube) {
    onclose();
    await cube.connect(c.id, c.name);
  }
</script>

<Sheet {open} {onclose} title="Buscar cubo">
  {#if error}
    <p class="hint">{error}</p>
  {:else}
    <p class="hint">Funciona con cubos inteligentes GAN. Gira cualquier cara para despertarlo. Si está conectado a otro teléfono, desconéctalo ahí primero.</p>
    <ul>
      {#each found.toSorted((a, b) => b.rssi - a.rssi) as c (c.id)}
        <li>
          <button class="row" onclick={() => pick(c)}>
            <span class="name">{c.name}</span>
            <span class="sig" aria-label="Señal">
              {#each [1, 2, 3, 4] as b}<i class:on={b <= signal(c.rssi)} style="height:{4 + b * 3}px"></i>{/each}
            </span>
          </button>
        </li>
      {/each}
    </ul>
    <div class="searching">
      <span class="pulse"></span>
      {#if slow && found.length === 0}
        No aparece ningún cubo. Revisa que tenga batería y acércalo al teléfono.
      {:else}
        Buscando…
      {/if}
    </div>
  {/if}
</Sheet>

<style>
  .hint { color: var(--ink-2); font-size: 15px; line-height: 1.45; margin-bottom: 16px; }
  ul { list-style: none; display: flex; flex-direction: column; gap: 8px; }
  .row {
    width: 100%; min-height: 60px; padding: 0 18px;
    display: flex; align-items: center; justify-content: space-between;
    background: var(--panel-2); border-radius: var(--r-m);
    font-weight: 650; font-size: 17px; text-align: left;
  }
  .row:active { background: var(--line); }
  .sig { display: inline-flex; align-items: flex-end; gap: 3px; }
  .sig i { width: 4px; border-radius: 1px; background: var(--line); }
  .sig i.on { background: var(--c-F); }
  .searching { display: flex; align-items: center; gap: 12px; color: var(--ink-2); font-size: 15px; padding: 18px 2px 6px; line-height: 1.4; }
  .pulse { flex: 0 0 10px; height: 10px; border-radius: 50%; background: var(--c-B); animation: pulse 1.2s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .25; transform: scale(.7); } }
</style>
