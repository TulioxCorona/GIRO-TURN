// Lee un algoritmo escrito por ti y dice qué caso resuelve.
import { SOLVED } from '../cube-state';
import { OLL_SOLVED_KEY, OLL_TABLE, PLL_SOLVED_KEY, PLL_TABLE, ollKey, pllKey } from '../cfop/cases';
import { caseFor } from './core';

const TOKEN = /^([URFDLB]w|[URFDLBurfdlbMESxyzXYZmes])(2'|'2|2|'|)/;
const MAX = 60;

export type Read =
  | { ok: true; alg: string; moves: number }
  | { ok: false; empty: boolean; error: string };

/** Distintos apóstrofos, comas, corchetes y "Rw" quedan en una sola forma: "R U R' r2". */
function clean(text: string): string {
  return text
    .replace(/[’‘`´′ʹʼ＇"”“]/g, "'")
    .replace(/²/g, '2').replace(/[×✕*]/g, '*')
    .replace(/[[{]/g, '(').replace(/[\]}]/g, ')')
    .replace(/[,;.·|/\\_\-–—]/g, ' ')
    .replace(/[\s\u200B-\u200D\uFEFF]+/g, ' ').trim();
}

/**
 * `xRepeat`: "(R U R' U') x2" puede ser "dos veces" o el paréntesis y luego una rotación x2.
 * Se prueban las dos lecturas y gana la que resuelve un caso.
 */
function parse(src: string, xRepeat: boolean): string[] | string {
  let i = 0;
  function group(depth: number): string[] | string {
    const out: string[] = [];
    while (i < src.length) {
      const c = src[i];
      if (c === ' ') { i++; continue; }
      if (c === ')') { if (!depth) return 'Hay un paréntesis que cierra de más.'; i++; return out; }
      if (c === '(') {
        i++;
        const inner = group(depth + 1);
        if (typeof inner === 'string') return inner;
        const rep = (xRepeat ? /^( ?[xX*] ?| ?)(\d)(?![\d'])/ : /^( ?\* ?|)(\d)(?![\d'])/).exec(src.slice(i));
        const n = rep ? Number(rep[2]) : 1;
        if (rep) i += rep[0].length;
        for (let k = 0; k < Math.min(6, n); k++) out.push(...inner);
        if (out.length > MAX * 2) return 'Es demasiado largo.';
        continue;
      }
      const m = TOKEN.exec(src.slice(i));
      if (!m) return `No entiendo «${src.slice(i).split(' ')[0].slice(0, 8)}».`;
      i += m[0].length;
      let b = m[1];
      if (b.length === 2) b = b[0].toLowerCase();          // Rw → r
      else if ('XYZ'.includes(b)) b = b.toLowerCase();
      else if ('mes'.includes(b)) b = b.toUpperCase();
      out.push(b + (m[2] === "'2" ? "2'" : m[2]));
    }
    if (depth) return 'Falta cerrar un paréntesis.';
    return out;
  }
  return group(0);
}

const isTurn = (t: string) => !/^[xyz]/.test(t);

export function readAlg(text: string): Read {
  const src = clean(text);
  if (!src) return { ok: false, empty: true, error: '' };
  const reads = [parse(src, true), parse(src, false)];
  const good = reads.filter((r): r is string[] => typeof r !== 'string');
  if (!good.length) return { ok: false, empty: false, error: reads[0] as string };
  const best = good.find((r) => r.length && solves(r.join(' ')).kind !== 'none') ?? good[0];
  if (!best.length) return { ok: false, empty: true, error: '' };
  if (best.length > MAX) return { ok: false, empty: false, error: `Es demasiado largo: lleva ${best.length} giros.` };
  return { ok: true, alg: best.join(' '), moves: best.filter(isTurn).length };
}

export type Solves = { kind: 'oll' | 'pll'; id: string } | { kind: 'none'; why: 'broken' | 'nothing' };

/** ¿Las dos primeras capas quedan como estaban? */
function f2lOk(st: string): boolean {
  for (let f = 1; f < 6; f++) for (let i = 0; i < 9; i++) if ((f === 3 || i >= 3) && st[f * 9 + i] !== SOLVED[f * 9 + i]) return false;
  return true;
}

/** Qué caso resuelve (la orientación desde la que empieza no importa). */
export function solves(alg: string): Solves {
  const st = caseFor(alg);
  if (!f2lOk(st)) return { kind: 'none', why: 'broken' };
  const o = ollKey(st);
  if (o !== OLL_SOLVED_KEY) { const id = OLL_TABLE.get(o); return id ? { kind: 'oll', id } : { kind: 'none', why: 'broken' }; }
  const p = pllKey(st);
  if (p === PLL_SOLVED_KEY) return { kind: 'none', why: 'nothing' };
  const id = PLL_TABLE.get(p);
  return id ? { kind: 'pll', id } : { kind: 'none', why: 'broken' };
}

/** Dos formas de escribir lo mismo ("R2'" y "R2") cuentan como el mismo algoritmo. */
export const sameAlg = (a: string, b: string) => a.replace(/2'/g, '2') === b.replace(/2'/g, '2');
