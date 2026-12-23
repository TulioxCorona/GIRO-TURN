// Consejos a partir de tus fases. Cada consejo estima cuánto tiempo hay por ganar, y con eso se ordenan:
// arriba va lo que más te bajaría el promedio, no lo que "se ve" peor.
import { analyze, TYPICAL_SHARE, type Analysis, type PhaseId } from './cfop/analysis';
import { fmt, type Solve } from './stats';
import type { Tool } from './intent.svelte';

export interface Tip { phase: PhaseId; title: string; text: string; gain: number; action?: { label: string; tool: Tool; ids?: string[] } }

export const MIN_SOLVES = 5;
const PHASE_NAME: Record<PhaseId, string> = { cross: 'cruz', f2l: 'F2L', oll: 'OLL', pll: 'PLL' };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const s1 = (ms: number) => (ms / 1000).toFixed(1);

/** Las últimas n resoluciones con fases confiables (de la más nueva a la más vieja). */
export function usable(solves: Solve[], n = 25): Analysis[] {
  const out: Analysis[] = [];
  for (let i = solves.length - 1; i >= 0 && (!n || out.length < n); i--) {
    if (solves[i].penalty === 'dnf') continue;
    const a = analyze(solves[i]);
    if (a && a.quality !== 'approx') out.push(a);
  }
  return out;
}

export function tipsFor(list: Analysis[]): Tip[] {
  if (list.length < MIN_SOLVES) return [];
  const of = (id: PhaseId) => list.map((a) => a.phases.find((p) => p.id === id)!);
  const total = avg(list.map((a) => a.total));
  if (!total) return [];
  const smart = list.filter((a) => a.quality !== 'manual');
  const tips: Tip[] = [];

  // ---------- Cruz ----------
  const withOpt = smart.filter((a) => a.crossOptimal != null && a.phases[0].moves > 0);
  if (withOpt.length >= MIN_SOLVES) {
    const mv = avg(withOpt.map((a) => a.phases[0].moves)), opt = avg(withOpt.map((a) => a.crossOptimal!));
    if (mv - opt >= 2.5) tips.push({
      phase: 'cross', gain: ((mv - opt - 1.5) * avg(withOpt.map((a) => a.phases[0].time))) / mv,
      title: `Tu cruz lleva ${mv.toFixed(1)} giros`,
      text: `La más corta de esas mezclas era de ${opt.toFixed(1)} en promedio. Planéala completa en la inspección antes de empezar.`,
      action: { label: 'Practicar cruz', tool: 'cross' },
    });
  }

  // ---------- F2L ----------
  if (smart.length >= MIN_SOLVES) {
    const layers = smart.filter((a) => a.byLayers).length / smart.length;
    const f2lTime = avg(smart.map((a) => a.phases[1].time)), idle = avg(smart.map((a) => a.f2lIdle));
    if (layers >= 0.5) tips.push({
      phase: 'f2l', gain: f2lTime * 0.35, title: 'Estás resolviendo por capas',
      text: 'Pones primero las esquinas y luego las aristas. Meter cada esquina junto con su arista (F2L) ahorra muchos giros y es el siguiente paso para bajar tu tiempo.',
      action: { label: 'Ver mis fases', tool: 'phases' },
    });
    else if (idle > 900) tips.push({
      phase: 'f2l', gain: idle * 0.5, title: `Pasas ${s1(idle)} s parado en el F2L`,
      text: 'Son las pausas buscando el siguiente par. Gira más lento y busca el próximo mientras metes el actual: sin pausas vas más rápido aunque muevas menos las manos.',
      action: { label: 'Ver mis fases', tool: 'phases' },
    });
  }

  // ---------- OLL y PLL ----------
  for (const id of ['oll', 'pll'] as const) {
    const K = id.toUpperCase();
    const ps = smart.map((a) => a.phases.find((p) => p.id === id)!).filter((p) => !p.skipped && !p.mistake && p.looks > 0);
    if (ps.length < 4) continue;
    const multi = ps.filter((p) => p.looks >= 2), one = ps.filter((p) => p.looks === 1);
    const count = (xs: typeof ps) => { const m = new Map<string, number>(); for (const p of xs) if (p.caseId) m.set(p.caseId, (m.get(p.caseId) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k); };
    const rate = multi.length / ps.length;
    if (rate >= 0.35) {
      const t2 = avg(multi.map((p) => p.time)), t1 = one.length >= 3 ? avg(one.map((p) => p.time)) : t2 * 0.6;
      const ids = count(multi).slice(0, 6);
      tips.push({
        phase: id, gain: rate * Math.max(0, t2 - t1), title: `Haces la ${K} en varios pasos`,
        text: `Pasó en ${multi.length} de ${ps.length} resoluciones, y ahí tardas ${s1(t2)} s. Aprender ${ids.length === 1 ? 'ese caso' : 'los casos que más te salen'} la deja en un solo algoritmo.`,
        action: { label: ids.length === 1 ? `Aprender ${id === 'oll' ? `OLL ${ids[0]}` : `${ids[0]}-perm`}` : `Aprender esos ${ids.length} casos`, tool: id, ids },
      });
    }
    const rec = avg(one.map((p) => p.recognition));
    if (one.length >= 4 && rec > 700) tips.push({
      phase: id, gain: rec - 450, title: `Tardas ${s1(rec)} s en reconocer la ${K}`,
      text: 'Es lo que pasa entre terminar la fase anterior y empezar el algoritmo. Practicar solo el reconocimiento es la forma más rápida de bajarlo.',
      action: { label: 'Practicar reconocimiento', tool: id === 'oll' ? 'recog-oll' : 'recog-pll' },
    });
    // Casos concretos que te cuestan más que los demás
    const by = new Map<string, number[]>();
    for (const p of one) if (p.caseId) by.set(p.caseId, [...(by.get(p.caseId) ?? []), p.time]);
    const rows = [...by].map(([k, v]) => ({ k, n: v.length, t: avg(v) })).sort((a, b) => a.t - b.t);
    if (rows.length >= 3) {
      const mid = rows[rows.length >> 1].t;
      const slow = rows.filter((r) => r.n >= 2 && r.t > mid * 1.35).sort((a, b) => b.t * b.n - a.t * a.n).slice(0, 4);
      if (slow.length) {
        const nm = (k: string) => (id === 'oll' ? `OLL ${k}` : `${k}-perm`);
        tips.push({
          phase: id, gain: slow.reduce((a, r) => a + r.n * (r.t - mid), 0) / list.length,
          title: slow.length === 1 ? `Se te atora la ${nm(slow[0].k)}` : `Se te atoran ${slow.length} casos de ${K}`,
          text: `${slow.map((r) => `${nm(r.k)}: ${fmt(r.t)}`).join(', ')}. Tus demás casos andan en ${fmt(mid)}.`,
          action: { label: slow.length === 1 ? 'Practicar ese caso' : 'Practicar esos casos', tool: id, ids: slow.map((r) => r.k) },
        });
      }
    }
  }

  // ---------- Proporción de cada fase ----------
  const TOOL: Record<PhaseId, Tip['action']> = {
    cross: { label: 'Practicar cruz', tool: 'cross' }, f2l: { label: 'Ver mis fases', tool: 'phases' },
    oll: { label: 'Entrenar OLL', tool: 'oll' }, pll: { label: 'Entrenar PLL', tool: 'pll' },
  };
  const HOW: Record<PhaseId, string> = {
    cross: 'Planéala completa durante la inspección.', f2l: 'Busca el siguiente par mientras resuelves el actual.',
    oll: 'Practica los casos que te salen seguido.', pll: 'Practica los casos que te salen seguido.',
  };
  for (const id of ['cross', 'f2l', 'oll', 'pll'] as PhaseId[]) {
    const share = avg(of(id).map((p) => p.time)) / total, typ = TYPICAL_SHARE[id];
    if (share - typ < 0.04) continue;
    tips.push({
      // Es la señal menos precisa: pesa menos que un problema concreto de la misma fase
      phase: id, gain: (share - typ) * total * 0.7,
      title: `La ${PHASE_NAME[id]} se lleva el ${Math.round(share * 100)} % de tu tiempo`.replace('La F2L', 'El F2L'),
      text: `En CFOP suele rondar el ${Math.round(typ * 100)} %. ${HOW[id]}`, action: TOOL[id],
    });
  }

  // Un consejo por fase (el que más rinde), y como mucho tres
  const best = new Map<PhaseId, Tip>();
  for (const t of tips) if (t.gain >= 200 && (!best.has(t.phase) || t.gain > best.get(t.phase)!.gain)) best.set(t.phase, t);
  return [...best.values()].sort((a, b) => b.gain - a.gain).slice(0, 3);
}
