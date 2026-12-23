<script lang="ts">
  import Sheet from './Sheet.svelte';
  import { settings, THEMES, type ThemeId } from '../lib/settings.svelte';
  import { applyTheme } from '../lib/theme';
  import { sToggle, sTap } from '../lib/sound';
  import { applyFrame } from '../lib/view';
  import { NORMAL, type Face } from '../lib/cube-state';

  const FACES: { f: Face; name: string }[] = [
    { f: 'U', name: 'Blanco' }, { f: 'D', name: 'Amarillo' }, { f: 'F', name: 'Verde' },
    { f: 'B', name: 'Azul' }, { f: 'R', name: 'Rojo' }, { f: 'L', name: 'Naranja' },
  ];
  /** Al frente solo puede ir un color de los 4 lados (no el de arriba ni su opuesto). */
  const side = (a: string, b: string) => {
    const x = NORMAL[a as Face], y = NORMAL[b as Face];
    return x[0] * y[0] + x[1] * y[1] + x[2] * y[2] === 0;
  };
  function setTop(f: Face) {
    settings.v.top = f;
    if (!side(f, settings.v.front)) settings.v.front = FACES.find((x) => side(f, x.f))!.f;
    settings.save(); applyFrame(); sTap();
  }
  function setFront(f: Face) {
    if (!side(settings.v.top, f)) return;
    settings.v.front = f; settings.save(); applyFrame(); sTap();
  }
  import { db } from '../lib/db.svelte';
  import { exportCsv, exportBackup, readBackup } from '../lib/backup';
  import { pll, oll } from '../lib/pll/trainer.svelte';
  import { cross } from '../lib/cross/trainer.svelte';
  import { f2l } from '../lib/f2l/trainer.svelte';
  import { askPermission, reschedule } from '../lib/reminder';
  import { toast } from '../lib/toast.svelte';
  const say = (m: string) => toast.say(m);
  async function toggleRemind(on: boolean) {
    if (on && !(await askPermission())) { settings.v.remind = false; settings.save(); say('Activa las notificaciones de Giro en los ajustes del teléfono'); return; }
    settings.v.remind = on; settings.save(); reschedule();
    if (on) say(`Te avisaré a las ${settings.v.remindAt} si no llegas a tu meta`);
  }

  let { open, onclose, onmessage }: { open: boolean; onclose: () => void; onmessage: (t: string) => void } = $props();
  let file: HTMLInputElement;

  const rows = [
    { k: 'inspection', t: 'Inspección de 15 segundos', d: 'Como en competencia: después de 15 s es +2 y después de 17 s es DNF.' },
    { k: 'voice', t: 'Avisos a los 8 y 12 segundos', d: 'Usa la voz del teléfono. Si no hay voz en español, suena un tono.' },
    { k: 'fourNext', t: 'Siguiente con 4 giros', d: 'Con tu cubo conectado: al terminar, gira una capa 4 veces seguidas y pasas a la siguiente mezcla sin tocar la pantalla. También en la práctica de F2L.' },
    { k: 'splits', t: 'Marcar fases con toques', d: 'Sin cubo: toca al terminar la cruz, el F2L y la OLL; el cuarto toque detiene el tiempo.' },
    { k: 'showNet', t: 'Dibujo de la mezcla', d: 'Sin cubo: muestra cómo debe quedar tu cubo al mezclarlo.' },
    { k: 'hideTime', t: 'Ocultar el tiempo al resolver', d: 'Solo lo ves al terminar, para no distraerte.' },
    { k: 'keepAwake', t: 'Pantalla siempre encendida', d: 'Mientras el cubo está conectado.' },
    { k: 'sounds', t: 'Sonidos de la app', d: 'Toques suaves en botones, al conectar y al terminar una resolución.' },
    { k: 'replaySound', t: 'Clic en las repeticiones', d: 'Cada giro suena al ver o grabar una repetición.' },
  ] as const;

  function toggle(k: (typeof rows)[number]['k']) {
    settings.v[k] = !settings.v[k];
    settings.save();
    sToggle(settings.v[k]);
  }
  function pickTheme(id: ThemeId) {
    settings.v.theme = id;
    settings.save();
    applyTheme(id);
    sTap();
  }

  async function run(f: () => Promise<string>) {
    try { onmessage(await f()); } catch (e: any) { onmessage(e?.message || 'No se pudo completar.'); }
  }
  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!f) return;
    run(async () => {
      const data = await readBackup(f);
      const n = await db.importAll(data);
      if (data?.pll) pll.importData(data.pll);
      if (data?.oll) oll.importData(data.oll);
      if (data?.cross) cross.importData(data.cross);
      if (data?.f2l) f2l.importData(data.f2l);
      if (data?.library) { try { const cur = JSON.parse(localStorage.getItem('giro.library') || '{}'); localStorage.setItem('giro.library', JSON.stringify({ ...data.library, ...cur })); } catch { /* nada */ } }
      return n === 1 ? 'Se agregó 1 resolución' : `Se agregaron ${n} resoluciones`;
    });
  }
</script>

<Sheet {open} {onclose} title="Ajustes">
  <h3 class="first">Tema</h3>
  <div class="themes" role="radiogroup" aria-label="Tema">
    {#each THEMES as t}
      <button class="theme" class:on={settings.v.theme === t.id} role="radio" aria-checked={settings.v.theme === t.id}
        onclick={() => pickTheme(t.id)} style="--tb:{t.bg}; --tp:{t.panel}; --ti:{t.ink}">
        <span class="sw2">
          <i class="bar"></i>
          <span class="dots"><i style="background:var(--c-R)"></i><i style="background:var(--c-F)"></i><i style="background:var(--c-B)"></i></span>
        </span>
        <b>{t.name}</b>
      </button>
    {/each}
  </div>
  <p class="note">{THEMES.find((t) => t.id === settings.v.theme)?.desc}</p>

  <h3>Orientación del cubo</h3>
  <p class="note">El color que verás arriba y al frente en el cubo 3D, las repeticiones y los videos. Si usas el giroscopio, sostén el cubo así al alinear.</p>
  <div class="orient">
    <span class="olbl">Arriba</span>
    <div class="colors" role="radiogroup" aria-label="Color arriba">
      {#each FACES as c}
        <button class="col" class:on={settings.v.top === c.f} role="radio" aria-checked={settings.v.top === c.f}
          aria-label={c.name} style="--c: var(--c-{c.f})" onclick={() => setTop(c.f)}></button>
      {/each}
    </div>
    <span class="olbl">Al frente</span>
    <div class="colors" role="radiogroup" aria-label="Color al frente">
      {#each FACES as c}
        <button class="col" class:on={settings.v.front === c.f} role="radio" aria-checked={settings.v.front === c.f}
          aria-label={c.name} disabled={!side(settings.v.top, c.f)} style="--c: var(--c-{c.f})" onclick={() => setFront(c.f)}></button>
      {/each}
    </div>
  </div>

  <h3>Grabar video con el cubo</h3>
  <p class="hsub">Graba la vista del cubo tal como la ves, con el giroscopio. Solo se guarda la última; al terminar toca "Video".</p>
  <div class="holds three">
    {#each [['off', 'Apagado'], ['solve', 'Al resolver'], ['scramble', 'Desde la mezcla']] as [k, t]}
      <button class:on={settings.v.recMode === k} onclick={() => { settings.v.recMode = k as any; settings.save(); sTap(); }}>{t}</button>
    {/each}
  </div>
  <label class="recsnd">
    <span><b>Sonido de giros en el video</b><small>Solo se oye en el archivo, no mientras resuelves.</small></span>
    <input type="checkbox" checked={settings.v.recSound} onchange={(e) => { settings.v.recSound = e.currentTarget.checked; settings.save(); }} />
  </label>

  <h3>Arranque sin cubo</h3>
  <p class="hsub">Cuánto mantener presionada la pantalla antes de soltar.</p>
  <div class="holds">
    {#each [[0, 'Al instante'], [300, '0.3 s'], [550, '0.55 s'], [1000, '1 s']] as [ms, t]}
      <button class:on={settings.v.holdMs === ms} onclick={() => { settings.v.holdMs = ms as number; settings.save(); sTap(); }}>{t}</button>
    {/each}
  </div>

  <h3>Meta diaria</h3>
  <div class="goal">
    <button class="step" aria-label="Menos" onclick={() => { reschedule(); settings.v.dailyGoal = Math.max(5, settings.v.dailyGoal - 5); settings.save(); sTap(); }}>−</button>
    <b class="num">{settings.v.dailyGoal}<small>&nbsp;resoluciones por día</small></b>
    <button class="step" aria-label="Más" onclick={() => { reschedule(); settings.v.dailyGoal = Math.min(200, settings.v.dailyGoal + 5); settings.save(); sTap(); }}>+</button>
  </div>

    <div class="remind">
    <label class="recsnd">
      <span><b>Recordatorio diario</b><small>Solo te avisa los días que no llegas a tu meta.</small></span>
      <input type="checkbox" checked={settings.v.remind} onchange={(e) => toggleRemind(e.currentTarget.checked)} />
    </label>
    {#if settings.v.remind}
      <label class="when">
        <span>Hora del aviso</span>
        <input type="time" value={settings.v.remindAt} onchange={(e) => { settings.v.remindAt = e.currentTarget.value || '19:00'; settings.save(); reschedule(); }} />
      </label>
    {/if}
  </div>

  <h3>Opciones</h3>
  <ul>
    {#each rows as r}
      <li>
        <button class="row" role="switch" aria-checked={settings.v[r.k]} onclick={() => toggle(r.k)}>
          <span class="txt"><b>{r.t}</b><small>{r.d}</small></span>
          <span class="sw" class:on={settings.v[r.k]}><i></i></span>
        </button>
      </li>
    {/each}
  </ul>

  <h3>Tus datos</h3>
  <p class="note">Todo se guarda solo en este teléfono. Haz un respaldo de vez en cuando.</p>
  <div class="data">
    <button class="btn btn-quiet" onclick={() => run(exportBackup)}>Guardar respaldo</button>
    <button class="btn btn-quiet" onclick={() => file.click()}>Restaurar respaldo</button>
    <button class="btn btn-ghost" onclick={() => run(exportCsv)}>Exportar sesión a CSV</button>
  </div>
  <input bind:this={file} type="file" accept="application/json,.json" hidden onchange={onFile} />
</Sheet>

<style>
  .hsub { color: var(--ink-2); font-size: 13px; margin: -4px 0 10px; }
  .holds { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 8px; }
  .holds button { min-height: 44px; border-radius: var(--r-m); background: var(--panel-2); font-size: 14px; font-weight: 600; color: var(--ink-2); }
  .holds.three { grid-template-columns: repeat(3, 1fr); }
  .recsnd { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0 14px; }
  .recsnd span { display: flex; flex-direction: column; gap: 2px; }
  .recsnd small { color: var(--ink-2); font-size: 13px; }
  .when { display: flex; align-items: center; justify-content: space-between; padding: 0 0 14px; font-size: 15px; }
  .when input { min-height: 42px; padding: 0 12px; border-radius: var(--r-m); background: var(--panel-2); color: var(--ink); font: inherit; font-weight: 650; border: 0; color-scheme: dark; }
  .recsnd input { width: 22px; height: 22px; accent-color: var(--ok); }
  .holds button.on { background: var(--ink); color: var(--mat-deep); }
  ul { list-style: none; }
  li + li { border-top: 1px solid var(--line); }
  .row { width: 100%; display: flex; align-items: center; gap: 16px; padding: 14px 0; text-align: left; }
  .txt { flex: 1; display: flex; flex-direction: column; gap: 3px; }
  .txt b { font-weight: 650; font-size: 16px; }
  .txt small { color: var(--ink-2); font-size: 13px; line-height: 1.4; }
  .sw { flex: 0 0 50px; height: 30px; border-radius: 15px; background: var(--panel-2); position: relative; transition: background .15s; }
  .sw i { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: var(--ink-2); transition: transform .15s, background .15s; }
  .sw.on { background: var(--ok); }
  .sw.on i { transform: translateX(20px); background: #fff; }
  h3 { font-size: 16px; font-weight: 700; margin: 24px 0 4px; }
  .orient { display: grid; grid-template-columns: auto 1fr; gap: 10px 14px; align-items: center; margin-bottom: 4px; }
  .olbl { font-size: 14px; font-weight: 600; color: var(--ink-2); }
  .colors { display: flex; gap: 8px; }
  .col { width: 38px; height: 38px; border-radius: 10px; background: var(--c); box-shadow: inset 0 -3px 0 rgba(0,0,0,.18), 0 0 0 1px var(--line); }
  .col.on { box-shadow: 0 0 0 3px var(--panel), 0 0 0 5px var(--ink); }
  .col:disabled { opacity: .18; }
  .goal { display: flex; align-items: center; gap: 12px; background: var(--panel-2); border-radius: var(--r-m); padding: 6px; }
  .goal b { flex: 1; text-align: center; font-size: 22px; font-weight: 750; }
  .goal b small { font-size: 13px; font-weight: 500; color: var(--ink-2); }
  .step { width: 48px; height: 48px; border-radius: 12px; background: var(--panel); font-size: 24px; font-weight: 500; }
  h3.first { margin-top: 0; margin-bottom: 10px; }
  .themes { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
  .theme { display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 12px; color: var(--ink-2); }
  .theme b { font-weight: 600; }
  .theme.on b { color: var(--ink); }
  .sw2 {
    width: 100%; aspect-ratio: 3 / 4; border-radius: 12px; background: var(--tb);
    display: flex; flex-direction: column; justify-content: space-between; padding: 7px;
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .theme.on .sw2 { box-shadow: 0 0 0 2px var(--ink); }
  .bar { height: 8px; border-radius: 3px; background: var(--tp); }
  .dots { display: flex; gap: 3px; justify-content: center; }
  .dots i { width: 8px; height: 8px; border-radius: 2px; }
  .note { color: var(--ink-2); font-size: 14px; line-height: 1.4; margin: 8px 0 12px; }
  .data { display: flex; flex-direction: column; gap: 8px; }
  .data .btn { width: 100%; }
</style>
