// Imagen para compartir una resolución (1080×1350, sirve para WhatsApp, feed e historias).
import type { Solve } from './stats';
import { fmtSolve, fmt } from './stats';
import { analyze } from './cfop/analysis';
import { shownSeq } from './notation';
import { deliverBlob } from './backup';
import { netCells } from './net';

const W = 1080, H = 1350, M = 84;
const FONT = "'Archivo Variable', system-ui, sans-serif";

function css(name: string) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
}

function font(c: CanvasRenderingContext2D, size: number, weight = 650, stretch: CanvasFontStretch = 'normal') {
  c.font = `${weight} ${size}px ${FONT}`;
  (c as any).fontStretch = stretch;
}

/** Corta un texto en renglones que quepan en el ancho. */
function wrap(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = []; let line = '';
  for (const w of text.split(/\s+/)) {
    const t = line ? line + ' ' + w : w;
    if (c.measureText(t).width > width && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

export interface CardInfo { ao5?: number | null; best?: boolean; session?: string }

export async function drawCard(s: Solve, info: CardInfo = {}): Promise<HTMLCanvasElement> {
  await Promise.all([600, 750, 800].map((w) => document.fonts.load(`${w} 40px 'Archivo Variable'`)));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const bg = css('--mat'), panel = css('--panel'), ink = css('--ink'), ink2 = css('--ink-2'), ink3 = css('--ink-3');
  const col = (f: string) => css(`--c-${f}`);

  c.fillStyle = bg; c.fillRect(0, 0, W, H);

  // Marca: la carita del cubo y el nombre
  const COLORS = ['U', 'R', 'F', 'D', 'L', 'B', 'F', 'U', 'R'];
  c.save(); c.translate(M + 38, M + 38); c.rotate(-0.1);
  c.fillStyle = '#0d1217'; rr(c, -38, -38, 76, 76, 14); c.fill();
  COLORS.forEach((f, i) => { c.fillStyle = col(f); rr(c, -31 + (i % 3) * 22, -31 + Math.floor(i / 3) * 22, 18, 18, 4); c.fill(); });
  c.restore();
  font(c, 44, 800, 'expanded'); c.fillStyle = ink; c.textBaseline = 'middle'; c.fillText('Giro', M + 104, M + 40);
  font(c, 30, 600); c.fillStyle = ink2; c.textAlign = 'right';
  c.fillText(new Date(s.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }), W - M, M + 40);
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';

  // Tiempo grande
  let y = 480;
  if (info.best) {
    font(c, 32, 750); const t = 'Nuevo mejor tiempo';
    const w = c.measureText(t).width + 44;
    c.fillStyle = col('D'); rr(c, M, y - 262, w, 56, 28); c.fill();
    c.fillStyle = '#1a1405'; c.fillText(t, M + 22, y - 223);
  }
  font(c, 230, 800, 'semi-expanded'); c.fillStyle = ink;
  c.fillText(fmtSolve(s), M - 8, y);

  // Datos debajo del tiempo
  y += 70;
  const facts: string[] = [];
  if (s.moves?.length && s.time) facts.push(`${s.moves.length} giros`, `${(s.moves.length / (s.time / 1000)).toFixed(1)} por segundo`);
  if (info.ao5 != null && info.ao5 !== Infinity) facts.push(`Ao5 ${fmt(info.ao5)}`);
  if (!facts.length && info.session) facts.push(info.session);
  font(c, 38, 600); c.fillStyle = ink2; c.fillText(facts.join('   ·   '), M, y);

  // Fases
  const an = analyze(s);
  let phases: { id: string; name: string; time: number; extra?: string }[] = [];
  if (an) phases = an.phases.map((p) => ({ id: p.id, name: p.name, time: p.time, extra: p.skipped ? 'Saltada' : p.caseId ? (p.id === 'oll' ? `OLL ${p.caseId}` : `${p.caseId}-perm`) : undefined }));
  else if (s.splits?.length === 3) {
    const e = [...s.splits, s.time];
    phases = ['cross', 'f2l', 'oll', 'pll'].map((id, i) => ({ id, name: ['Cruz', 'F2L', 'OLL', 'PLL'][i], time: Math.max(0, e[i] - (e[i - 1] ?? 0)) }));
  }
  y += 80;
  if (phases.length) {
    const total = phases.reduce((a, p) => a + p.time, 0) || 1;
    const bw = W - 2 * M; let x = M;
    c.save(); rr(c, M, y, bw, 34, 17); c.clip();
    for (const p of phases) { const w = (p.time / total) * bw; c.fillStyle = css(`--ph-${p.id}`); c.fillRect(x, y, Math.max(0, w - 4), 34); x += w; }
    c.restore();
    y += 74;
    const cw = bw / 4;
    phases.forEach((p, i) => {
      const x0 = M + i * cw;
      c.fillStyle = css(`--ph-${p.id}`); c.beginPath(); c.arc(x0 + 10, y - 11, 10, 0, Math.PI * 2); c.fill();
      font(c, 32, 650); c.fillStyle = ink2; c.fillText(p.name, x0 + 30, y);
      font(c, 52, 750); c.fillStyle = ink; c.fillText(fmt(p.time), x0, y + 62);
      if (p.extra) { font(c, 28, 600); c.fillStyle = ink3; c.fillText(p.extra, x0, y + 104); }
    });
    y += 150;
  }

  // Mezcla: dibujo y texto en una tarjeta al fondo
  font(c, 36, 650);
  const lines = wrap(c, shownSeq(s.scramble), W - 2 * M - 72).slice(0, 4);
  const u = 26, gap = 5;
  const netH = 9 * u + 2 * gap;
  const ch = 96 + lines.length * 52 + netH + 40;
  const cy = H - M - ch;
  c.fillStyle = panel; rr(c, M, cy, W - 2 * M, ch, 28); c.fill();
  font(c, 28, 600); c.fillStyle = ink3; c.fillText('Mezcla', M + 36, cy + 58);
  font(c, 36, 650); c.fillStyle = ink;
  lines.forEach((l, i) => c.fillText(l, M + 36, cy + 112 + i * 52));
  const nx = (W - (12 * u + 2 * gap)) / 2, ny = cy + 112 + lines.length * 52;
  for (const k of netCells(s.scramble)) {
    c.fillStyle = col(k.c);
    rr(c, nx + k.x * u + Math.floor(k.x / 3) * gap, ny + k.y * u + Math.floor(k.y / 3) * gap, u - 4, u - 4, 5); c.fill();
  }
  return cv;
}

export async function shareSolve(s: Solve, info: CardInfo = {}) {
  const cv = await drawCard(s, info);
  const blob: Blob = await new Promise((res) => cv.toBlob((b) => res(b!), 'image/png'));
  const t = fmtSolve(s).replace(/[^0-9a-zA-Z]+/g, '-');
  await deliverBlob(`giro-${t}.png`, blob, 'Compartir tiempo');
}

import { db } from './db.svelte';
import { averageOf, eff } from './stats';
import { toast } from './toast.svelte';

/** Ao5 y si fue récord, contando solo hasta esa resolución. */
export function infoFor(s: Solve): CardInfo {
  const i = db.solves.findIndex((x) => x.id === s.id);
  const upto = i >= 0 ? db.solves.slice(0, i + 1) : [s];
  const times = upto.map(eff);
  const t = eff(s);
  const prev = times.slice(0, -1);
  return {
    ao5: averageOf(times, 5),
    best: t !== Infinity && prev.length >= 1 && t < Math.min(...prev),
    session: db.sessions.find((x) => x.id === db.current)?.name,
  };
}

let busy = false;
export async function share(s: Solve) {
  if (busy) return; busy = true;
  try { await shareSolve(s, infoFor(s)); }
  catch (e: any) { if (!/cancel/i.test(String(e?.message))) toast.say('No se pudo compartir la imagen'); }
  finally { busy = false; }
}
