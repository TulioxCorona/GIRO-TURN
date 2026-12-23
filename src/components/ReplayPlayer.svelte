<script lang="ts">
  import { onMount } from 'svelte';
  import { Cube3D, FACE_COLORS } from '../lib/cube3d';
  import { fmt } from '../lib/stats';
  import { deliverBlob } from '../lib/backup';
  import { turnClick, setRecordingTap } from '../lib/sound';
  import { renderSolveVideo, canEncode } from '../lib/video';
  import { currentView } from '../lib/view';
  import { buildTimeline } from '../lib/replaydata';
  import { countTurns } from '../lib/resolve';
  import { settings } from '../lib/settings.svelte';
  import type { Solve } from '../lib/stats';

  let { solve, onmessage }: { solve: Solve; onmessage?: (t: string) => void } = $props();

  // Misma línea de tiempo que el video: estado real al empezar y giroscopio grabado.
  const tl = buildTimeline(solve);
  const names = tl.names;
  const moves = names.map((m, i) => [m, tl.times[i]] as [string, number]);
  const duration = tl.end + 300;

  let host: HTMLDivElement;
  let view: Cube3D;
  let pos = $state(0);        // ms
  let idx = $state(0);        // giros que ya cuentan
  let playing = $state(false);
  let speed = $state(1);
  let recording = $state(false);
  let progress = $state(0);
  let lastKey = '';

  /** Dibuja el instante `pos` (solo si algo cambió). */
  function draw(force = false) {
    if (!view) return;
    const pose = tl.poseAt(pos);
    const orient = tl.orientAt ? tl.orientAt(pos) : undefined;
    const key = pose.key + (orient ? orient.toArray().map((v) => v.toFixed(3)).join(',') : '') + pose.slice.toArray().map((v) => v.toFixed(3)).join(',');
    if (force || key !== lastKey) { view.renderPose(pose.state, pose.turning, pose.slice, orient); lastKey = key; }
    // Clic por cada giro nuevo que empieza
    if (pose.count > idx && playing && settings.v.replaySound) {
      for (let i = idx; i < pose.count; i++) turnClick(names[i].endsWith('2'));
    }
    idx = pose.count;
  }

  function seek(ms: number) {
    pos = Math.max(0, Math.min(duration, ms));
    idx = tl.indexAt(pos);
    draw(true);
  }

  function step(dt: number) {
    pos = Math.min(duration, pos + dt * speed);
    draw();
    if (pos >= duration) playing = false;
  }

  function toggle() {
    if (!playing && pos >= duration) seek(0);
    playing = !playing;
  }

  onMount(() => {
    view = new Cube3D({ preserve: true, manual: true });
    view.setFixedView(currentView());
    host.appendChild(view.canvas);
    requestAnimationFrame(() => { view.resize(); seek(0); });
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = now - last; last = now;
      if (playing) step(dt);
    };
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => requestAnimationFrame(() => draw(true)));
    ro.observe(host);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); view.dispose(); };
  });

  // ---------- Video ----------

  const dark = new Set(['U', 'D', 'F', 'L']);

  /** Video rápido: se arma cuadro por cuadro en segundos, sin reproducirlo en tiempo real. */
  async function record() {
    if (recording) return;
    if (!canEncode()) return recordLive();
    recording = true; progress = 0; playing = false;
    try {
      const blob = await renderSolveVideo(solve, settings.v.replaySound, (p) => (progress = p), currentView());
      await deliverBlob(`giro-${fmt(solve.time).replace(/[:.]/g, '-')}.mp4`, blob);
      onmessage?.('Video listo');
    } catch (e: any) {
      // Si el codificador rápido falla, se graba a la antigua.
      recording = false;
      return recordLive();
    }
    recording = false;
  }

  /** Respaldo para teléfonos sin codificador: graba la repetición en tiempo real. */
  async function recordLive() {
    if (recording) return;
    const W = 720, H = 1080;
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const ctx = out.getContext('2d')!;
    const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) { onmessage?.('Este teléfono no puede grabar video desde la app.'); return; }
    const stream = out.captureStream(30);
    // Los clics de cada giro también van en el video.
    const audio = settings.v.replaySound ? setRecordingTap(true) : null;
    audio?.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    recording = true;
    playing = false;
    speed = 1;
    seek(0);

    const draw = () => {
      ctx.fillStyle = '#1C2733';
      ctx.fillRect(0, 0, W, H);
      // Cubo
      const c = view.canvas;
      const s = Math.min(W / c.width, 720 / c.height);
      const cw = c.width * s, ch = c.height * s;
      ctx.drawImage(c, (W - cw) / 2, 200 + (720 - ch) / 2, cw, ch);
      // Tiempo
      ctx.fillStyle = '#E8EDF2';
      ctx.textAlign = 'center';
      (ctx as any).fontStretch = 'expanded';
      ctx.font = "800 120px 'Archivo Variable', sans-serif";
      ctx.fillText(fmt(pos), W / 2, 150);
      ctx.font = "600 30px 'Archivo Variable', sans-serif";
      ctx.fillStyle = '#9AABBD';
      ctx.fillText(`${countTurns(names.slice(0, idx))} giros`, W / 2, 200);
      // Últimos giros
      const recent = moves.slice(Math.max(0, idx - 8), idx);
      const tw = 72, gap = 10;
      let x = W / 2 - (recent.length * (tw + gap) - gap) / 2;
      for (const [m] of recent) {
        ctx.fillStyle = FACE_COLORS[m[0]];
        ctx.beginPath(); (ctx as any).roundRect(x, 950, tw, 72, 14); ctx.fill();
        ctx.fillStyle = dark.has(m[0]) ? '#13202C' : '#FFFFFF';
        ctx.font = "750 34px 'Archivo Variable', sans-serif";
        ctx.fillText(m, x + tw / 2, 998);
        x += tw + gap;
      }
      ctx.font = "700 26px 'Archivo Variable', sans-serif";
      ctx.fillStyle = '#6B7F94';
      ctx.fillText('Giro', W / 2, 1060);
    };

    rec.start(250);
    const t0 = performance.now();
    let last = t0;
    await new Promise<void>((done) => {
      const tick = (now: number) => {
        step(now - last); last = now;
        draw();
        if (now - t0 < duration + 1500) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    rec.stop();
    await new Promise((r) => (rec.onstop = r));
    setRecordingTap(false);
    recording = false;
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    try {
      await deliverBlob(`giro-${fmt(solve.time).replace(/[:.]/g, '-')}.${ext}`, new Blob(chunks, { type: type.split(';')[0] }));
      onmessage?.('Video listo');
    } catch (e: any) {
      onmessage?.('No se pudo guardar el video.');
    }
  }
</script>

<div class="player">
  <div class="stage" bind:this={host}>
    <div class="clock num">{fmt(pos)}<small>{countTurns(names.slice(0, idx))} de {countTurns(names)} giros</small></div>
  </div>
  <div class="controls">
    <button class="play" onclick={toggle} disabled={recording} aria-label={playing ? 'Pausar' : 'Reproducir'}>
      {#if playing}
        <svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
      {:else}
        <svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" /></svg>
      {/if}
    </button>
    <input type="range" min="0" max={duration} step="10" value={pos} disabled={recording}
      oninput={(e) => { playing = false; seek(+(e.target as HTMLInputElement).value); }} aria-label="Posición" />
    <button class="mute" onclick={() => { settings.v.replaySound = !settings.v.replaySound; settings.save(); }}
      aria-label={settings.v.replaySound ? 'Quitar sonido' : 'Poner sonido'} aria-pressed={settings.v.replaySound}>
      <svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
        {#if settings.v.replaySound}<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />{:else}<path d="M16 9.5l5 5M21 9.5l-5 5" />{/if}
      </svg>
    </button>
    <button class="speed" onclick={() => (speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1)} disabled={recording}>{speed}×</button>
  </div>
  <button class="btn btn-quiet rec" onclick={record} disabled={recording} style="--p: {progress * 100}%">
    <span class="dot" class:on={recording}></span>
    {recording ? (progress > 0 ? `Creando video… ${Math.round(progress * 100)} %` : 'Creando video…') : 'Guardar video'}
  </button>
</div>

<style>
  .player { display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px; }
  .stage { position: relative; height: 260px; background: var(--mat); border-radius: var(--r-m); overflow: hidden; }
  .stage :global(canvas) { width: 100%; height: 100%; display: block; }
  .clock { position: absolute; left: 14px; top: 10px; font-size: 22px; font-weight: 750; font-stretch: 115%; display: flex; flex-direction: column; pointer-events: none; }
  .clock small { font-size: 12px; font-weight: 500; color: var(--ink-2); font-stretch: 100%; }
  .controls { display: flex; align-items: center; gap: 10px; }
  .play { width: 48px; height: 48px; border-radius: 50%; background: var(--ink); color: var(--mat-deep); display: grid; place-items: center; flex: 0 0 48px; }
  .play svg { width: 22px; height: 22px; fill: currentColor; }
  input[type='range'] { flex: 1; accent-color: var(--c-D); height: 32px; }
  .mute { width: 40px; height: 40px; display: grid; place-items: center; color: var(--ink-2); flex: 0 0 40px; }
  .mute svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  .speed { min-width: 52px; min-height: 40px; border-radius: 999px; background: var(--panel-2); font-weight: 650; font-size: 14px; }
  .rec { width: 100%; position: relative; overflow: hidden; }
  .rec:disabled { background: linear-gradient(90deg, var(--panel-2) var(--p), var(--panel) var(--p)); }
  .rec .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--bad); }
  .rec .dot.on { animation: blink 1s infinite; }
  @keyframes blink { 50% { opacity: .2; } }
</style>
