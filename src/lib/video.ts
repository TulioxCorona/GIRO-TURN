// Video de una resolución, hecho cuadro por cuadro (no en tiempo real):
// el teléfono genera cada imagen y la codifica tan rápido como puede.
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { Cube3D, FACE_COLORS } from './cube3d';
import { fmt, type Solve } from './stats';
import { scheduleClick, makeNoise } from './sound';
import { buildTimeline } from './replaydata';
import { countTurns } from './resolve';
import { shown } from './notation';

const W = 720, H = 1080, FPS = 30;
const CUBE = 720;           // lado del área del cubo en el video
const TAIL = 1200;          // ms extra al final, con el cubo resuelto
const dark = new Set(['U', 'D', 'F', 'L']);

export const canEncode = () => typeof (globalThis as any).VideoEncoder === 'function';

async function pickVideoCodec(): Promise<string | null> {
  for (const codec of ['avc1.42001f', 'avc1.4d001f', 'avc1.640028', 'avc1.42002a']) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 3_000_000, framerate: FPS });
      if (r.supported) return codec;
    } catch { /* siguiente */ }
  }
  return null;
}

async function pickAudio(): Promise<{ codec: string; mux: 'aac' | 'opus'; rate: number } | null> {
  if (typeof (globalThis as any).AudioEncoder !== 'function') return null;
  const tries = [
    { codec: 'mp4a.40.2', mux: 'aac' as const, rate: 44100 },
    { codec: 'opus', mux: 'opus' as const, rate: 48000 },
  ];
  for (const t of tries) {
    try {
      const r = await AudioEncoder.isConfigSupported({ codec: t.codec, sampleRate: t.rate, numberOfChannels: 1, bitrate: 96000 });
      if (r.supported) return t;
    } catch { /* siguiente */ }
  }
  return null;
}

export async function renderSolveVideo(solve: Solve, withSound: boolean, onProgress: (p: number) => void,
  viewPose?: Parameters<Cube3D['setFixedView']>[0]): Promise<Blob> {
  const tl = buildTimeline(solve);
  const moves = tl.names;
  const times = tl.times;
  const end = tl.end;
  const total = end + TAIL;

  const vcodec = await pickVideoCodec();
  if (!vcodec) throw new Error('Este teléfono no puede crear el video.');
  const audio = withSound ? await pickAudio() : null;

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: W, height: H, frameRate: FPS },
    audio: audio ? { codec: audio.mux, numberOfChannels: 1, sampleRate: audio.rate } : undefined,
    fastStart: 'in-memory',
  });

  let failure: any = null;
  const venc = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => (failure = e),
  });
  venc.configure({ codec: vcodec, width: W, height: H, bitrate: 3_000_000, framerate: FPS, latencyMode: 'quality' });

  // ---------- Audio: todos los clics se calculan de una vez ----------
  if (audio) {
    const len = Math.ceil((total / 1000) * audio.rate);
    const off = new OfflineAudioContext(1, len, audio.rate);
    const noise = makeNoise(off);
    const gain = off.createGain();
    gain.gain.value = 0.9;
    gain.connect(off.destination);
    moves.forEach((m, i) => scheduleClick(off, gain, times[i] / 1000, m.endsWith('2'), noise));
    const buf = await off.startRendering();
    const aenc = new AudioEncoder({ output: (c, meta) => muxer.addAudioChunk(c, meta), error: (e) => (failure = e) });
    aenc.configure({ codec: audio.codec, sampleRate: audio.rate, numberOfChannels: 1, bitrate: 96000 });
    const data = buf.getChannelData(0);
    const block = 1024;
    for (let i = 0; i < data.length; i += block) {
      const part = data.subarray(i, Math.min(i + block, data.length));
      const ad = new AudioData({ format: 'f32-planar', sampleRate: audio.rate, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round((i / audio.rate) * 1e6), data: part.slice() });
      aenc.encode(ad);
      ad.close();
    }
    await aenc.flush();
    aenc.close();
  }

  // ---------- Imagen ----------
  const view = new Cube3D({ manual: true, preserve: true });
  let lastPose = '';
  view.setRenderSize(CUBE, CUBE);
  if (viewPose) view.setFixedView(viewPose);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  try { await document.fonts.load("800 120px 'Archivo Variable'"); } catch { /* sin fuente */ }

  const frames = Math.ceil((total / 1000) * FPS);
  for (let f = 0; f < frames; f++) {
    if (failure) break;
    const t = (f * 1000) / FPS;
    const pose = tl.poseAt(t);
    const k = pose.count;
    const orient = tl.orientAt ? tl.orientAt(t) : undefined;
    // Si el cubo no cambió desde el cuadro anterior, no se vuelve a dibujar.
    const poseKey = pose.key + (orient ? orient.toArray().map((v) => v.toFixed(3)).join(',') : '') + pose.slice.toArray().map((v) => v.toFixed(3)).join(',');
    if (poseKey !== lastPose) { view.renderPose(pose.state, pose.turning, pose.slice, orient); lastPose = poseKey; }

    ctx.fillStyle = '#1C2733';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(view.canvas, 0, 200, CUBE, CUBE);
    ctx.textAlign = 'center';
    (ctx as any).fontStretch = 'expanded';
    ctx.fillStyle = '#E8EDF2';
    ctx.font = "800 120px 'Archivo Variable', sans-serif";
    ctx.fillText(fmt(t >= end ? solve.time : t), W / 2, 150);
    ctx.font = "600 30px 'Archivo Variable', sans-serif";
    ctx.fillStyle = '#9AABBD';
    ctx.fillText(`${countTurns(moves.slice(0, k))} giros`, W / 2, 200);
    const recent = moves.slice(Math.max(0, k - 8), k);
    const tw = 72, gap = 10;
    let x = W / 2 - (recent.length * (tw + gap) - gap) / 2;
    for (const m of recent) {
      ctx.fillStyle = FACE_COLORS[m[0]];
      ctx.beginPath(); (ctx as any).roundRect(x, 950, tw, 72, 14); ctx.fill();
      ctx.fillStyle = dark.has(m[0]) ? '#13202C' : '#FFFFFF';
      ctx.font = "750 34px 'Archivo Variable', sans-serif";
      ctx.fillText(shown(m), x + tw / 2, 998);
      x += tw + gap;
    }
    ctx.font = "700 26px 'Archivo Variable', sans-serif";
    ctx.fillStyle = '#6B7F94';
    ctx.fillText('Giro', W / 2, 1060);

    const frame = new VideoFrame(canvas, { timestamp: Math.round((f * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    venc.encode(frame, { keyFrame: f % (FPS * 2) === 0 });
    frame.close();
    // No llenar la cola del codificador; también deja respirar a la interfaz.
    while (venc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 1));
    if (f % 6 === 0) { onProgress(f / frames); await new Promise((r) => setTimeout(r, 0)); }
  }
  await venc.flush();
  venc.close();
  view.dispose();
  if (failure) throw failure;
  muxer.finalize();
  onProgress(1);
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}
