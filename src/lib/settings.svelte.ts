const KEY = 'giro.settings';

export type ThemeId = 'tapete' | 'grafito' | 'noche' | 'claro' | 'vino';
export const THEMES: { id: ThemeId; name: string; desc: string; bg: string; panel: string; ink: string; light?: boolean }[] = [
  { id: 'tapete', name: 'Tapete', desc: 'Azul de tapete de competencia', bg: '#1C2733', panel: '#243241', ink: '#E8EDF2' },
  { id: 'grafito', name: 'Grafito', desc: 'Gris neutro, sin color', bg: '#1E1F22', panel: '#2A2C30', ink: '#ECECEC' },
  { id: 'noche', name: 'Noche', desc: 'Negro puro, gasta menos batería en pantallas OLED', bg: '#000000', panel: '#121417', ink: '#F2F4F7' },
  { id: 'vino', name: 'Vino', desc: 'Rojo oscuro, cálido para la noche', bg: '#231419', panel: '#311C23', ink: '#F3E9EC' },
  { id: 'claro', name: 'Claro', desc: 'Para usar con mucha luz o de día', bg: '#EEF1F4', panel: '#FFFFFF', ink: '#15202B', light: true },
];

interface S {
  inspection: boolean;   // 15 s de inspección
  voice: boolean;        // avisos a los 8 y 12 s
  hideTime: boolean;     // ocultar el tiempo mientras resuelves
  keepAwake: boolean;    // pantalla encendida con el cubo conectado
  guided: boolean;       // guiar la mezcla con el cubo
  sounds: boolean;       // sonidos de la interfaz
  replaySound: boolean;  // clic en cada giro de las repeticiones
  theme: ThemeId;
  top: string;           // cara del esquema estándar que se ve arriba (U blanco, D amarillo…)
  front: string;         // cara que se ve al frente
  dailyGoal: number;     // resoluciones por día
  holdMs: number;        // sin cubo: cuánto mantener presionado antes de soltar
  splits: boolean;       // sin cubo: marcar las fases con toques
  showNet: boolean;      // sin cubo: dibujo de la mezcla
  recMode: 'off' | 'solve' | 'scramble';  // grabar la vista del cubo
  recSound: boolean;     // clics de giros dentro del video
  pllAuto: boolean;      // entrenador de PLL: pasar solo al siguiente caso
  fourNext: boolean;     // cuatro giros seguidos de una capa: siguiente mezcla
  remind: boolean;       // recordatorio diario
  remindAt: string;      // hora del recordatorio (HH:MM)
}

const defaults: S = { inspection: true, voice: true, hideTime: false, keepAwake: true, guided: true, sounds: true, replaySound: true, theme: 'tapete', top: 'U', front: 'F', dailyGoal: 20, holdMs: 300, splits: false, showNet: true, recMode: 'solve', recSound: true, pllAuto: true, fourNext: true, remind: false, remindAt: '19:00' };

function load(): S {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return defaults; }
}

class Settings {
  v = $state<S>(load());
  save() { localStorage.setItem(KEY, JSON.stringify(this.v)); }
}

export const settings = new Settings();
