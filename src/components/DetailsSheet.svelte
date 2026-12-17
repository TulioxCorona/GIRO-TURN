<script lang="ts">
  import Sheet from './Sheet.svelte';
  import Battery from './Battery.svelte';
  import { cube } from '../lib/cube.svelte';

  let { open, onclose }: { open: boolean; onclose: () => void } = $props();

  const time = (t: number) => new Date(t).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

  async function disconnect() { onclose(); await cube.disconnect(); }
  async function forget() { onclose(); await cube.disconnect(); cube.forget(); }
</script>

<Sheet {open} {onclose} title={cube.deviceName || 'Tu cubo'}>
  <dl>
    <div><dt>Batería</dt><dd><Battery level={cube.battery} /></dd></div>
    {#if cube.hw.name}<div><dt>Modelo</dt><dd>{cube.hw.name}</dd></div>{/if}
    {#if cube.deviceId}<div><dt>Dirección</dt><dd class="num">{cube.deviceId}</dd></div>{/if}
    {#if cube.hw.sw}<div><dt>Firmware</dt><dd class="num">{cube.hw.sw}</dd></div>{/if}
    {#if cube.hw.hw}<div><dt>Hardware</dt><dd class="num">{cube.hw.hw}</dd></div>{/if}
    {#if cube.hw.date}<div><dt>Fabricado</dt><dd class="num">{cube.hw.date}</dd></div>{/if}
    {#if cube.hw.gyro !== undefined}<div><dt>Giroscopio</dt><dd>{cube.hw.gyro ? 'Sí' : 'No'}</dd></div>{/if}
  </dl>

  {#if cube.log.length}
    <h3>Historial de conexión</h3>
    <ol class="log">
      {#each cube.log as l}
        <li><span class="num">{time(l.t)}</span>{l.text}</li>
      {/each}
    </ol>
  {/if}

  <div class="actions">
    {#if cube.status === 'demo'}
      <button class="btn btn-quiet" onclick={() => { onclose(); cube.stopDemo(); }}>Salir de la prueba</button>
    {:else}
      <button class="btn btn-quiet" onclick={disconnect}>Desconectar</button>
      <button class="btn btn-ghost" onclick={forget}>Olvidar este cubo</button>
    {/if}
  </div>
</Sheet>

<style>
  dl { display: flex; flex-direction: column; }
  dl div { display: flex; justify-content: space-between; align-items: center; min-height: 48px; border-bottom: 1px solid var(--line); gap: 16px; }
  dt { color: var(--ink-2); font-size: 15px; }
  dd { font-weight: 600; font-size: 15px; text-align: right; }
  h3 { font-size: 15px; font-weight: 650; color: var(--ink-2); margin: 24px 0 8px; }
  .log { list-style: none; font-size: 14px; color: var(--ink-2); display: flex; flex-direction: column; gap: 6px; max-height: 160px; overflow-y: auto; }
  .log span { color: var(--ink-3); margin-right: 12px; }
  .actions { display: flex; flex-direction: column; gap: 6px; margin-top: 24px; }
</style>
