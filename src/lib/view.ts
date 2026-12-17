// Un solo cubo 3D para toda la app: el mismo lienzo se mueve entre pantallas,
// así el teléfono no tiene que mantener dos dibujos 3D al mismo tiempo.
import * as THREE from 'three';
import { Cube3D, frameFor } from './cube3d';
import { settings } from './settings.svelte';
import type { Face } from './cube-state';
import { cube } from './cube.svelte';
import { gyroRef } from './gyro';

let view: Cube3D | null = null;

export function getView(): Cube3D {
  if (view) return view;
  view = new Cube3D();
  view.setState(cube.facelets);
  applyFrame();
  cube.on({
    move: (m, next) => view!.pushMove(m, next),
    facelets: (s) => view!.setState(s),
    gyro: (q) => {
      if (!cube.gyroOn) return;
      // Ejes de GAN (+X rojo, +Y azul, +Z blanco) a ejes de la escena.
      gyroRef.last.set(q.x, q.z, -q.y, q.w).normalize();
      if (!gyroRef.basis) gyroRef.basis = gyroRef.last.clone().conjugate();
      view!.setOrientation(gyroRef.basis.clone().multiply(gyroRef.last));
    },
  });
  return view;
}

export function alignGyro() {
  gyroRef.basis = gyroRef.last.clone().conjugate();
  const v = getView();
  v.resetAdjust();
  v.setOrientation(new THREE.Quaternion());
}

/** Aplica el color de arriba y de al frente elegidos en Ajustes. */
export function applyFrame() {
  view?.setFrame(frameFor(settings.v.top as Face, settings.v.front as Face));
}

/** Orientación actual (color elegido + ajuste del dedo) para repeticiones y videos. */
export function currentView() { return getView().getView(); }
