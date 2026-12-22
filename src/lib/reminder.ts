// Recordatorio diario: una notificación a la hora que elijas, solo los días que no llegas a tu meta.
// Una notificación programada no puede revisar tu meta al sonar, así que se reprograma cada vez
// que abres la app o resuelves: si hoy ya cumpliste, se quita la de hoy y siguen desde mañana.
import { LocalNotifications } from '@capacitor/local-notifications';
import { isNative } from './ble';
import { settings } from './settings.svelte';
import { db } from './db.svelte';

const BASE = 1000, DAYS = 14;

export async function askPermission(): Promise<boolean> {
  if (!isNative) return true;
  try {
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
    return p.display === 'granted';
  } catch { return false; }
}

let pending: ReturnType<typeof setTimeout> | null = null;
/** Reprograma los avisos (se agrupan las llamadas seguidas). */
export function reschedule() {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => { pending = null; void run(); }, 400);
}

async function run() {
  if (!isNative) return;
  try {
    await LocalNotifications.cancel({ notifications: Array.from({ length: DAYS }, (_, i) => ({ id: BASE + i })) });
    if (!settings.v.remind) return;
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    const [h, m] = (settings.v.remindAt || '19:00').split(':').map(Number);
    const goal = settings.v.dailyGoal;
    const now = Date.now();
    const list = [];
    for (let k = 0; k < DAYS; k++) {
      const d = new Date(); d.setHours(h, m, 0, 0); d.setDate(d.getDate() + k);
      if (d.getTime() < now + 60_000) continue;
      if (k === 0 && db.todayCount >= goal) continue;   // hoy ya cumpliste
      const left = k === 0 ? Math.max(1, goal - db.todayCount) : goal;
      const streak = k === 0 ? db.streak : 0;
      list.push({
        id: BASE + k,
        title: streak > 1 ? `No rompas tu racha de ${streak} días` : 'Un rato con el cubo',
        body: k === 0 && db.todayCount > 0 ? `Llevas ${db.todayCount} de ${goal} hoy. Te faltan ${left}.` : `Tu meta de hoy son ${goal} resoluciones.`,
        schedule: { at: d, allowWhileIdle: true },
        smallIcon: 'ic_stat_giro',
      });
    }
    if (list.length) await LocalNotifications.schedule({ notifications: list });
  } catch { /* sin permisos o sin soporte: no pasa nada */ }
}
