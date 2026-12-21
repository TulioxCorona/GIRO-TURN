// Un solo cubo 3D para toda la app: el mismo lienzo se mueve entre pantallas,
// así el teléfono no tiene que mantener dos dibujos 3D al mismo tiempo.
import * as THREE from 'three';
import { Cube3D, frameFor } from './cube3d';
import { settings } from './settings.svelte';
import { SOLVED, type Face } from './cube-state';
import { cube } from './cube.svelte';
import { gyroRef } from './gyro';

let view: Cube3D | null = null;

export function getView(): Cube3D {
  if (view) return view;
  view = new Cube3D();
  view.setState(cube.facelets);
  applyFrame();
  cube.on({
    move: (m, next) => { view!.pushMove(m, next); if (next === SOLVED) straightenSoon(); },
    facelets: (s) => { view!.setState(s); if (s === SOLVED) straightenSoon(); },
    gyro: (q) => {
      if (!cube.gyroOn) return;
      // Ejes de GAN (+X rojo, +Y azul, +Z blanco) a ejes de la escena.
      gyroRef.last.set(q.x, q.z, -q.y, q.w).normalize();
      if (!gyroRef.basis) gyroRef.basis = gyroRef.last.clone().conjugate();
      const raw = gyroRef.basis.clone().multiply(gyroRef.last);
      view!.setOrientation(stabilize(raw));
    },
  });
  return view;
}

// ----- Estabilizador -----
// El sensor del cubo se desvía poco a poco aunque esté quieto. Cuando gira muy despacio
// (menos de unos grados por segundo), la vista se queda fija y ese desvío se absorbe en la
// referencia, en vez de dibujarse. Al moverlo de verdad, la vista lo sigue al instante.
const STILL = 10;   // °/s: por debajo, está quieto
const MOVE = 22;    // °/s: por encima, se está moviendo (histéresis)
const NUDGE = 4;    // °: si el sensor se aleja más que esto de lo mostrado, se sigue aunque vaya lento
// Muestras recientes (sin el ajuste de quieto) para medir la velocidad en una ventana de ~250 ms:
// por Bluetooth los datos llegan en ráfagas, y medir entre dos seguidos da picos falsos.
let hist: { t: number; q: THREE.Quaternion }[] = [];
let moving = true;
const shown = new THREE.Quaternion();

function stabilize(raw: THREE.Quaternion): THREE.Quaternion {
  if (![raw.x, raw.y, raw.z, raw.w].every(Number.isFinite)) return shown.clone();
  const now = performance.now();
  // Se guarda la orientación "sin corregir" del sensor para que la corrección no falsee la velocidad
  hist.push({ t: now, q: gyroRef.last.clone() });
  while (hist.length > 2 && now - hist[1].t > 250) hist.shift();
  const old = hist[0];
  const span = (now - old.t) / 1000;
  const rate = span > 0.08 ? THREE.MathUtils.radToDeg(old.q.angleTo(gyroRef.last)) / span : 0;
  if (moving && span > 0.08 && rate < STILL) moving = false;
  else if (!moving && (rate > MOVE || THREE.MathUtils.radToDeg(shown.angleTo(raw)) > NUDGE * 4)) moving = true;
  if (moving) { shown.copy(raw); return raw; }
  // Quieto: se mantiene lo mostrado y la referencia se corrige para que, al volver a moverlo,
  // no haya salto ni se acumule el desvío.
  gyroRef.basis!.premultiply(shown.clone().multiply(raw.clone().invert())).normalize();
  return shown.clone();
}

// Al quedar resuelto, la vista vuelve a tus colores elegidos (quita giros de capas del medio acumulados).
let straightenT: ReturnType<typeof setTimeout> | null = null;
function straightenSoon() {
  if (straightenT) clearTimeout(straightenT);
  straightenT = setTimeout(() => { straightenT = null; if (cube.facelets === SOLVED) view?.resetSlice(); }, 350);
}

export function alignGyro() {
  hist = []; moving = true; shown.identity();
  gyroRef.basis = gyroRef.last.clone().conjugate();
  const v = getView();
  v.resetAdjust();
  v.resetSlice();
  v.setOrientation(new THREE.Quaternion());
}

/** Aplica el color de arriba y de al frente elegidos en Ajustes. */
export function applyFrame() {
  view?.setFrame(frameFor(settings.v.top as Face, settings.v.front as Face));
  view?.resetSlice();
}

/** Orientación actual (color elegido + ajuste del dedo) para repeticiones y videos. */
export function currentView() { return getView().getView(); }
