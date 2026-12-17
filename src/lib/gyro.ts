import * as THREE from 'three';
/** Calibración del giroscopio; vive fuera de la vista para no perderse al cambiar de pestaña. */
export const gyroRef: { basis: THREE.Quaternion | null; last: THREE.Quaternion } = { basis: null, last: new THREE.Quaternion() };
