// Avisos de inspección: voz del teléfono (funciona sin internet si el motor de
// voz tiene español instalado) y, si falla, un tono.
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { isNative } from './ble';

let ctx: AudioContext | null = null;

export function beep(times = 1, freq = 880) {
  try {
    ctx ??= new AudioContext();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      const t = ctx.currentTime + i * 0.18;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(ctx.destination);
      o.start(t); o.stop(t + 0.13);
    }
  } catch { /* sin audio */ }
}

export async function say(text: string, fallbackBeeps = 1) {
  if (isNative) {
    try {
      await TextToSpeech.speak({ text, lang: 'es-MX', rate: 1.15, volume: 1, category: 'ambient' });
      return;
    } catch { /* sin motor de voz */ }
  }
  beep(fallbackBeeps);
}
