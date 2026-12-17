// Sonidos hechos en el momento con Web Audio: no pesan nada y funcionan sin internet.
import { settings } from './settings.svelte';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Destino extra (para meter los sonidos en un video mientras se graba). */
let tap: MediaStreamAudioDestinationNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function ac() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function out() {
  return master!;
}

/** Tono corto con ataque rápido y caída suave. */
function tone(freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: AudioNode) {
  const c = ac();
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(to ?? out());
  if (tap && !to) g.connect(tap);
  o.start(at); o.stop(at + dur + 0.02);
}

/**
 * Programa un clic de giro en cualquier contexto de audio (también uno sin conexión,
 * para meterlo en un video). Plástico que encaja: un golpe de ruido filtrado (el roce de
 * las piezas) más un "toc" grave corto (el imán que asienta la capa).
 */
export function scheduleClick(c: BaseAudioContext, dest: AudioNode, at: number, double: boolean, noise: AudioBuffer, extra?: AudioNode | null) {
  const pitch = 0.92 + Math.random() * 0.16;
  const hit = (t: number, v: number) => {
    const n = c.createBufferSource();
    n.buffer = noise;
    n.playbackRate.value = pitch;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2600 * pitch; bp.Q.value = 1.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55 * v, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    n.connect(bp).connect(g).connect(dest);
    if (extra) g.connect(extra);
    n.start(t, Math.random() * 0.15, 0.06);
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.value = 170 * pitch;
    og.gain.setValueAtTime(0.0001, t + 0.012);
    og.gain.exponentialRampToValueAtTime(0.35 * v, t + 0.018);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.082);
    o.connect(og).connect(dest);
    if (extra) og.connect(extra);
    o.start(t + 0.012); o.stop(t + 0.1);
  };
  hit(at, 1);
  if (double) hit(at + 0.075, 0.8);
}

/** Ruido blanco corto para los clics. */
export function makeNoise(c: BaseAudioContext) {
  const b = c.createBuffer(1, Math.floor(c.sampleRate * 0.25), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export function turnClick(double = false) {
  const c = ac();
  scheduleClick(c, out(), c.currentTime + 0.005, double, noiseBuf!, tap);
}

export function setRecordingTap(on: boolean): MediaStreamAudioDestinationNode | null {
  const c = ac();
  tap = on ? c.createMediaStreamDestination() : null;
  return tap;
}

// ---------- Sonidos de la interfaz ----------

const enabled = () => settings.v.sounds;

/** Toque suave para botones. */
export function sTap() {
  if (!enabled()) return;
  const t = ac().currentTime;
  tone(1320, t, 0.05, 0.12, 'triangle');
}

/** Cambio de pestaña: más suave aún. */
export function sTab() {
  if (!enabled()) return;
  const t = ac().currentTime;
  tone(980, t, 0.04, 0.08, 'triangle');
}

/** Interruptor: sube al encender, baja al apagar. */
export function sToggle(on: boolean) {
  if (!enabled()) return;
  const t = ac().currentTime;
  tone(on ? 660 : 880, t, 0.06, 0.14, 'triangle');
  tone(on ? 990 : 590, t + 0.055, 0.08, 0.14, 'triangle');
}

/** Cubo conectado. */
export function sConnected() {
  if (!enabled()) return;
  const t = ac().currentTime;
  [523.25, 783.99].forEach((f, i) => tone(f, t + i * 0.09, 0.22, 0.16));
}

/** Resolución terminada. */
export function sSolved() {
  if (!enabled()) return;
  const t = ac().currentTime;
  [659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.07, 0.3, 0.15));
}

/** Nuevo mejor tiempo: arpegio más brillante. */
export function sRecord() {
  if (!enabled()) return;
  const t = ac().currentTime;
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
    tone(f, t + i * 0.065, 0.4, 0.14);
    tone(f * 2, t + i * 0.065, 0.18, 0.04, 'triangle');
  });
}

/** Algo no salió (borrar, error). */
export function sSoft() {
  if (!enabled()) return;
  const t = ac().currentTime;
  tone(440, t, 0.08, 0.12, 'triangle');
  tone(330, t + 0.07, 0.12, 0.12, 'triangle');
}
