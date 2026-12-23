// Exportar e importar: en Android se guarda un archivo y se abre el menú de compartir
// (puedes mandarlo a Drive, WhatsApp, correo o guardarlo en Archivos).
import { turnsOf } from './resolve';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './ble';
import { db } from './db.svelte';
import { eff, fmt } from './stats';
import { shownSeq } from './notation';

async function deliver(name: string, text: string, mime: string) {
  if (!isNative) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
    return;
  }
  const w = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: name, files: [w.uri], dialogTitle: 'Guardar o enviar' });
}

const stamp = () => new Date().toISOString().slice(0, 10);

export async function exportBackup(): Promise<string> {
  const data: any = await db.exportAll();
  // Entrenadores, prácticas y biblioteca de algoritmos (viven fuera de la base de tiempos)
  try { data.pll = JSON.parse(localStorage.getItem('giro.pll') || 'null'); data.oll = JSON.parse(localStorage.getItem('giro.oll') || 'null'); data.cross = JSON.parse(localStorage.getItem('giro.cross') || 'null'); data.f2l = JSON.parse(localStorage.getItem('giro.f2l') || 'null'); data.library = JSON.parse(localStorage.getItem('giro.library') || 'null'); } catch { /* sin datos */ }
  await deliver(`giro-respaldo-${stamp()}.json`, JSON.stringify(data), 'application/json');
  return 'Respaldo listo';
}

export async function exportCsv(): Promise<string> {
  const session = db.sessions.find((s) => s.id === db.current)?.name ?? 'sesion';
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = ['No.,Tiempo,Penalizacion,Tiempo final (s),Mezcla,Fecha,Giros,Giros por segundo'];
  db.solves.forEach((s, i) => {
    const n = turnsOf(s) || '';
    const tps = s.moves?.length && s.time ? (turnsOf(s) / (s.time / 1000)).toFixed(2) : '';
    const final = eff(s) === Infinity ? 'DNF' : (eff(s) / 1000).toFixed(3);
    lines.push([i + 1, fmt(s.time), s.penalty === 'ok' ? '' : s.penalty.toUpperCase(), final, q(shownSeq(s.scramble)), new Date(s.date).toISOString(), n, tps].join(','));
  });
  const safe = session.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sesion';
  await deliver(`giro-${safe}-${stamp()}.csv`, '﻿' + lines.join('\n'), 'text/csv');
  return 'CSV listo';
}

export async function readBackup(f: File): Promise<any> {
  try { return JSON.parse(await f.text()); }
  catch { throw new Error('El archivo no es un respaldo de Giro.'); }
}

/** Guarda un archivo binario (como un video) y abre el menú de compartir. */
export async function deliverBlob(name: string, blob: Blob, dialogTitle = 'Guardar o enviar video') {
  if (!isNative) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    return;
  }
  const b64: string = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
  const w = await Filesystem.writeFile({ path: name, data: b64, directory: Directory.Cache });
  await Share.share({ title: name, files: [w.uri], dialogTitle });
}

/** Tiempos del entrenador de PLL en CSV. */
export async function exportPllCsv(rows: { caso: string; modo: string; t: number; d: number; alg: string }[]): Promise<string> {
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = ['Caso,Modo,Tiempo,Tiempo (s),Fecha,Algoritmo'];
  for (const r of rows) lines.push([r.caso, r.modo, fmt(r.t), (r.t / 1000).toFixed(3), r.d ? new Date(r.d).toISOString() : '', q(r.alg)].join(','));
  await deliver(`giro-pll-${stamp()}.csv`, '\ufeff' + lines.join('\n'), 'text/csv');
  return 'CSV listo';
}
