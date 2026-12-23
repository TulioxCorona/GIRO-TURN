// Grabación en vivo de la vista del cubo mientras resuelves (o desde la mezcla).
// Lo que se ve en pantalla es lo que queda en el video, con el giroscopio incluido.
// El video se codifica al momento; los clics de los giros se generan solo dentro del
// archivo al guardarlo, nunca suenan por la bocina.
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { getView } from './view';
import { cube } from './cube.svelte';
import { timer } from './timer.svelte';
import { settings } from './settings.svelte';
import { FACE_COLORS } from './cube3d';
import { fmt, fmtSolve } from './stats';
import { shown } from './notation';
import { scheduleClick, makeNoise } from './sound';
import { deliverBlob } from './backup';
import { toast } from './toast.svelte';
import { countTurns } from './resolve';

const W = 720, H = 1080, FPS = 30, CUBE = 720;
const MAX_MS = 5 * 60_000;     // nunca más de 5 minutos
const TAIL = 1200;             // sigue grabando un poco al terminar
const dark = new Set(['U', 'D', 'F', 'L']);

interface Take {
  chunks: [EncodedVideoChunk, EncodedVideoChunkMetadata | undefined][];
  moves: [string, number][];    // giro y ms desde el inicio de la grabación
  dur: number;
  solveId?: string;
  codec: string;
}

async function pickCodec(): Promise<string | null> {
  if (typeof (globalThis as any).VideoEncoder !== 'function') return null;
  for (const codec of ['avc1.42001f', 'avc1.4d001f', 'avc1.640028']) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 2_500_000, framerate: FPS });
      if (r.supported) return codec;
    } catch { /* siguiente */ }
  }
  return null;
}

class LiveRecorder {
  /** Grabación lista para guardar (la de la última resolución). */
  ready = $state<Take | null>(null);
  recording = $state(false);
  saving = $state(false);

  private take: Take | null = null;
  private enc: VideoEncoder | null = null;
  private t0 = 0;
  private frame = 0;
  private tick: ReturnType<typeof setInterval> | null = null;
  private cubeBuf = document.createElement('canvas');
  private out = document.createElement('canvas');
  private offMove: (() => void) | null = null;
  private fixAt = 0;
  private stopAt = 0;
  private failed = false;
  private prevPhase = '';

  constructor() {
    this.cubeBuf.width = this.cubeBuf.height = CUBE;
    this.out.width = W; this.out.height = H;
  }

  /** Llamar cuando cambia la fase del cronómetro. */
  sync(phase: string, smart: boolean) {
    const mode = settings.v.recMode;
    if (!smart || mode === 'off') { if (this.recording) this.discard(); return; }
    const prev = this.prevPhase; this.prevPhase = phase;
    // Al salir de "resolviendo" se sigue grabando un poco más; la resolución guardada se liga después.
    if (prev === 'solving' && phase !== 'solving' && this.recording && !this.stopAt) { this.stopAt = performance.now() + TAIL; return; }
    const startPhase = mode === 'scramble' ? 'scrambling' : 'solving';
    if (phase === startPhase && !this.recording) void this.start();
    const abort = phase === 'loading' || (mode === 'solve' && phase === 'scrambling');
    if (abort && this.recording && !this.stopAt) this.discard();
  }

  /** La resolución terminó y se guardó con este id. */
  finished(solveId: string) {
    if (this.take && this.recording) this.take.solveId = solveId;
    else if (this.ready && !this.ready.solveId) this.ready.solveId = solveId;
  }

  /** Se canceló el intento o se cambió de mezcla sin resolver. */
  discard() {
    this.stopEncoder();
    this.take = null;
    this.recording = false;
    this.stopAt = 0;
  }

  private async start() {
    const codec = await pickCodec();
    if (!codec) { if (!this.failed) toast.say('Este teléfono no puede grabar video'); this.failed = true; return; }
    this.take = { chunks: [], moves: [], dur: 0, codec };
    const take = this.take;
    this.enc = new VideoEncoder({
      output: (c, m) => take.chunks.push([c, m]),
      error: () => { this.discard(); },
    });
    this.enc.configure({ codec, width: W, height: H, bitrate: 2_500_000, framerate: FPS, latencyMode: 'realtime' });
    this.t0 = performance.now();
    this.frame = 0;
    // Cada giro llega directo del cubo (la lista de cube.moves solo guarda los últimos 60).
    this.offMove?.();
    this.offMove = cube.on({
      move: (m: string) => { if (this.take === take) take.moves.push([m, performance.now() - this.t0]); },
      corrected: () => { this.fixAt = performance.now(); },
    }) as any;
    this.stopAt = 0;
    this.recording = true;
    const v = getView();
    v.afterRender = (c) => this.grab(c);
    v.touch();
    this.tick = setInterval(() => this.step(), 1000 / FPS);
  }

  /** Copia el cuadro recién dibujado del cubo (cuadrado, centrado). */
  private grab(c: HTMLCanvasElement) {
    const ctx = this.cubeBuf.getContext('2d')!;
    const s = Math.min(c.width, c.height);
    ctx.clearRect(0, 0, CUBE, CUBE);
    ctx.drawImage(c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, CUBE, CUBE);
  }

  private step() {
    const take = this.take, enc = this.enc;
    if (!take || !enc) return;
    const now = performance.now();
    const t = now - this.t0;
    this.draw(take);
    // Un cuadro por cada 1/30 s transcurrido (si el teléfono se atrasa, se repite el último)
    const want = Math.floor((t / 1000) * FPS);
    while (this.frame <= want && enc.state === 'configured') {
      const f = new VideoFrame(this.out, { timestamp: Math.round((this.frame * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      if (enc.encodeQueueSize < 8) enc.encode(f, { keyFrame: this.frame % (FPS * 2) === 0 });
      f.close();
      this.frame++;
    }
    if ((this.stopAt && now >= this.stopAt) || t > MAX_MS) void this.finish();
  }

  private draw(take: Take) {
    const ctx = this.out.getContext('2d')!;
    ctx.fillStyle = '#1C2733';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(this.cubeBuf, 0, 200, CUBE, CUBE);
    ctx.textAlign = 'center';
    (ctx as any).fontStretch = 'expanded';
    // Texto grande: el tiempo, o qué está pasando
    let big = '', small = '';
    const p = timer.phase;
    if (this.stopAt && timer.last) { big = fmtSolve(timer.last); small = 'Resuelto'; }
    else if (p === 'solving') big = fmt(performance.now() - timer.startAt);
    else if (p === 'inspecting') { big = String(Math.max(0, Math.ceil(15 - (performance.now() - timer.inspectAt) / 1000))); small = 'Inspección'; }
    else { big = 'Mezcla'; small = ' '; }
    ctx.fillStyle = '#E8EDF2';
    ctx.font = "800 120px 'Archivo Variable', sans-serif";
    ctx.fillText(big, W / 2, 150);
    const k = take.moves.length;
    ctx.font = "600 30px 'Archivo Variable', sans-serif";
    ctx.fillStyle = '#9AABBD';
    ctx.fillText(small || `${countTurns(take.moves.map(([m]) => m))} giros`, W / 2, 200);
    // Últimos giros
    const recent = take.moves.slice(Math.max(0, k - 8)).map(([m]) => m);
    const tw = 72, gap = 10;
    let x = W / 2 - (recent.length * (tw + gap) - gap) / 2;
    for (const m of recent) {
      ctx.fillStyle = FACE_COLORS[m[0] as keyof typeof FACE_COLORS];
      ctx.beginPath(); (ctx as any).roundRect(x, 950, tw, 72, 14); ctx.fill();
      ctx.fillStyle = dark.has(m[0]) ? '#13202C' : '#FFFFFF';
      ctx.font = "750 34px 'Archivo Variable', sans-serif";
      ctx.fillText(shown(m), x + tw / 2, 998);
      x += tw + gap;
    }
    ctx.font = "700 26px 'Archivo Variable', sans-serif";
    ctx.fillStyle = '#6B7F94';
    ctx.fillText('Giro', W / 2, 1060);
    // Aviso: el cubo mandó su estado real y la vista se corrigió (puede verse como un salto)
    if (performance.now() - this.fixAt < 1200) {
      ctx.font = "650 26px 'Archivo Variable', sans-serif";
      ctx.fillStyle = '#F2A600';
      ctx.fillText('Estado corregido con el cubo', W / 2, 250);
    }
  }

  private stopEncoder() {
    if (this.tick) clearInterval(this.tick);
    this.tick = null;
    const v = getView();
    v.afterRender = null;
    this.offMove?.();
    this.offMove = null;
  }

  private async finish() {
    const take = this.take, enc = this.enc;
    this.stopEncoder();
    this.recording = false;
    this.stopAt = 0;
    if (!take || !enc) return;
    try { await enc.flush(); enc.close(); } catch { this.take = null; return; }
    take.dur = (this.frame * 1000) / FPS;
    this.enc = null;
    this.take = null;
    if (take.chunks.length) this.ready = take;
  }

  /** ¿Hay video de esta resolución? */
  has(solveId?: string) { return !!solveId && this.ready?.solveId === solveId; }

  /** Arma el MP4 (con clics si se pidió) y lo comparte. */
  async save() {
    const take = this.ready;
    if (!take || this.saving) return;
    this.saving = true;
    try {
      let audio: { codec: string; mux: 'aac' | 'opus'; rate: number } | null = null;
      if (settings.v.recSound && typeof (globalThis as any).AudioEncoder === 'function') {
        for (const t of [{ codec: 'mp4a.40.2', mux: 'aac' as const, rate: 44100 }, { codec: 'opus', mux: 'opus' as const, rate: 48000 }]) {
          try { if ((await AudioEncoder.isConfigSupported({ codec: t.codec, sampleRate: t.rate, numberOfChannels: 1, bitrate: 96000 })).supported) { audio = t; break; } } catch { /* siguiente */ }
        }
      }
      const muxer = new Muxer({
        target: new ArrayBufferTarget(),
        video: { codec: 'avc', width: W, height: H, frameRate: FPS },
        audio: audio ? { codec: audio.mux, numberOfChannels: 1, sampleRate: audio.rate } : undefined,
        fastStart: 'in-memory',
      });
      for (const [c, m] of take.chunks) muxer.addVideoChunk(c, m);
      if (audio) {
        const len = Math.ceil((take.dur / 1000) * audio.rate) + 1;
        const off = new OfflineAudioContext(1, len, audio.rate);
        const noise = makeNoise(off);
        const gain = off.createGain(); gain.gain.value = 0.9; gain.connect(off.destination);
        for (const [m, t] of take.moves) if (t < take.dur) scheduleClick(off, gain, t / 1000, m.endsWith('2'), noise);
        const buf = await off.startRendering();
        let fail: any = null;
        const aenc = new AudioEncoder({ output: (c, meta) => muxer.addAudioChunk(c, meta), error: (e) => (fail = e) });
        aenc.configure({ codec: audio.codec, sampleRate: audio.rate, numberOfChannels: 1, bitrate: 96000 });
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i += 1024) {
          const part = data.subarray(i, Math.min(i + 1024, data.length));
          const ad = new AudioData({ format: 'f32-planar', sampleRate: audio.rate, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round((i / audio.rate) * 1e6), data: part.slice() });
          aenc.encode(ad); ad.close();
        }
        await aenc.flush(); aenc.close();
        if (fail) throw fail;
      }
      muxer.finalize();
      const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
      const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
      await deliverBlob(`giro-${stamp}.mp4`, blob, 'Guardar o enviar video');
    } catch (e: any) {
      if (!/cancel/i.test(String(e?.message))) toast.say('No se pudo guardar el video');
    } finally {
      this.saving = false;
    }
  }
}

export const liverec = new LiveRecorder();
