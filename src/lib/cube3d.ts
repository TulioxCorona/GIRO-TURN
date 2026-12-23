// Cubo 3D estilo GAN sin stickers, dibujado con three.js.
// Rendimiento: todas las piezas son 3 dibujos instanciados (cuerpos, caras y tapas
// de centro), solo se redibuja cuando algo cambia, y cada giro nuevo termina el
// anterior al instante para que la vista nunca se quede atrás del cubo real.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SOLVED, NORMAL, stickerGeometry, parseMove, applyMove, type Face, type V3 } from './cube-state';
import { isSlicePair, compensation, SLICE_WINDOW } from './slices';

/** Colores de plástico parecidos a los de un GAN sin stickers. */
export const FACE_COLORS: Record<string, string> = {
  U: '#F7F8F5', R: '#E8202E', F: '#00B44A', D: '#FFE100', L: '#FF7A00', B: '#0A6CF0',
  X: '#6B7278', // pieza que no importa en esta práctica
};

const HOME = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, -0.62, 0, 'XYZ'));
const Z = new THREE.Vector3(0, 0, 1);

function roundedShape(size: number, r: number) {
  const s = size / 2;
  const sh = new THREE.Shape();
  sh.moveTo(-s + r, -s);
  sh.lineTo(s - r, -s); sh.quadraticCurveTo(s, -s, s, -s + r);
  sh.lineTo(s, s - r); sh.quadraticCurveTo(s, s, s - r, s);
  sh.lineTo(-s + r, s); sh.quadraticCurveTo(-s, s, -s, s - r);
  sh.lineTo(-s, -s + r); sh.quadraticCurveTo(-s, -s, -s + r, -s);
  return sh;
}

// ---------- Flechas ----------

/** Flecha recta en el plano XY, apuntando a +X. */
function straightArrow(len: number, w: number, headW: number, headL: number) {
  const s = new THREE.Shape();
  const a = -len / 2, b = len / 2 - headL;
  s.moveTo(a, -w / 2); s.lineTo(b, -w / 2); s.lineTo(b, -headW / 2); s.lineTo(len / 2, 0);
  s.lineTo(b, headW / 2); s.lineTo(b, w / 2); s.lineTo(a, w / 2); s.closePath();
  return s;
}

/** Arco con punta. dir = -1 horario, +1 antihorario (visto desde +Z). */
function arcArrow(r: number, w: number, sweep: number, dir: number, headW: number, headL: number, doubleHead: boolean) {
  const s = new THREE.Shape();
  const start = Math.PI / 2 + (dir < 0 ? sweep / 2 : -sweep / 2);
  const headAng = headL / r;
  const end = start + dir * (sweep - headAng);
  const N = 40;
  const pt = (rad: number, ang: number) => new THREE.Vector2(Math.cos(ang) * rad, Math.sin(ang) * rad);
  const outer: THREE.Vector2[] = [], inner: THREE.Vector2[] = [];
  for (let i = 0; i <= N; i++) {
    const ang = start + (end - start) * (i / N);
    outer.push(pt(r + w / 2, ang));
    inner.push(pt(r - w / 2, ang));
  }
  s.setFromPoints([
    ...outer,
    pt(r + headW / 2, end), pt(r, end + dir * headAng), pt(r - headW / 2, end),
    ...inner.reverse(),
  ]);
  if (doubleHead) {
    // Segunda punta detrás de la primera: giro doble
    const e2 = end - dir * headAng * 0.9;
    const h = new THREE.Shape();
    h.setFromPoints([pt(r + headW / 2, e2), pt(r, e2 + dir * headAng), pt(r - headW / 2, e2)]);
    return [s, h];
  }
  return [s];
}

interface Anim { face: Face; quarters: number; move: string; t0: number; dur: number; bodies: number[]; tiles: number[] }

/**
 * Giro del modelo para que el color `top` quede arriba y `front` al frente.
 * Las letras son las caras del esquema estándar: U blanco, D amarillo, F verde, B azul, R rojo, L naranja.
 */
export function frameFor(top: Face, front: Face): THREE.Quaternion {
  const nt = new THREE.Vector3(...NORMAL[top]);
  const nf = new THREE.Vector3(...NORMAL[front]);
  if (Math.abs(nt.dot(nf)) > 0.5) return new THREE.Quaternion();
  const nr = nt.clone().cross(nf);
  const m = new THREE.Matrix4().makeBasis(nr, nt, nf).transpose();
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

export class Cube3D {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private root = new THREE.Group();
  private bodies: THREE.InstancedMesh;
  private tiles: THREE.InstancedMesh;
  private bodyBase: THREE.Matrix4[] = [];
  private bodyCell: V3[] = [];
  private tileBase: THREE.Matrix4[] = [];
  private tileCell: V3[] = [];
  private state = SOLVED;
  /** Giros animándose ahora (varios a la vez solo si son capas paralelas, como en un M). */
  private anims: Anim[] = [];
  /** Estado final conocido tras todos los giros recibidos. */
  private finalState = SOLVED;
  private manual = false;
  /** Compensación de capas del medio (solo con la vista fija). */
  private compensate = true;
  private sliceQ = new THREE.Quaternion();
  private sliceAnim: { base: THREE.Quaternion; move: string; t0: number; dur: number } | null = null;
  /** Capas del medio con giroscopio: compensación que se ajusta a lo que mide el sensor. */
  private gyroSlices: { axis: THREE.Vector3; angle: number; t0: number; born: number; m0: THREE.Quaternion }[] = [];
  private gsQ = new THREE.Quaternion();
  private gsTmp = new THREE.Quaternion();
  private lastPush: { move: string; at: number; paired: boolean } | null = null;
  private tmpRoot = new THREE.Quaternion();
  private target = HOME.clone();
  private current = HOME.clone();
  private dirty = true;
  private lastFrame = 0;
  private raf = 0;
  private resizeObs: ResizeObserver;
  private hint: { move: string; quarters: number; face: Face } | null = null;
  private hintGroup = new THREE.Group();
  private hintKey = '';
  private tmpM = new THREE.Matrix4();
  private tmpQ = new THREE.Quaternion();
  private tmpC = new THREE.Color();

  constructor(opts: { preserve?: boolean; manual?: boolean } = {}) {
    this.manual = !!opts.manual;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cube3d';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera.position.set(0, 0, 12.5);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x5a6a7c, 2.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(-3, 7, 8);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 0.6);
    rim.position.set(6, -2, 4);
    this.scene.add(rim);

    // Cuerpo de cada pieza: plástico oscuro que solo se ve en las uniones.
    const bodyGeo = new RoundedBoxGeometry(0.985, 0.985, 0.985, 2, 0.1);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x15181c });
    this.bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, 26);
    let k = 0;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (!x && !y && !z) continue;
      const m = new THREE.Matrix4().makeTranslation(x, y, z);
      this.bodies.setMatrixAt(k, m);
      this.bodyBase.push(m);
      this.bodyCell.push([x, y, z]);
      k++;
    }

    // Caras de color: casi todo el lado de la pieza, con borde biselado y brillo UV.
    const tileGeo = new THREE.ExtrudeGeometry(roundedShape(0.9, 0.12), {
      depth: 0.012, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.025, bevelSegments: 2, curveSegments: 4,
    });
    const tileMat = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 70, specular: 0x3a3a3a });
    this.tiles = new THREE.InstancedMesh(tileGeo, tileMat, 54);
    for (let i = 0; i < 54; i++) {
      const g = stickerGeometry(i);
      const n = new THREE.Vector3(...g.normal);
      const pos = new THREE.Vector3(...g.pos).addScaledVector(n, 0.475);
      const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromUnitVectors(Z, n), new THREE.Vector3(1, 1, 1));
      this.tiles.setMatrixAt(i, m);
      this.tiles.setColorAt(i, this.tmpC.set(FACE_COLORS[SOLVED[i]]));
      this.tileBase.push(m);
      this.tileCell.push(g.pos);
    }

    // Tapas de los centros (como las de los GAN, sin logotipo).
    const capGeo = new THREE.CircleGeometry(0.3, 32);
    const capMat = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 120, specular: 0x666666, transparent: true, opacity: 0.1 });
    const caps = new THREE.InstancedMesh(capGeo, capMat, 6);
    (['U', 'R', 'F', 'D', 'L', 'B'] as Face[]).forEach((f, i) => {
      const n = new THREE.Vector3(...NORMAL[f]);
      caps.setMatrixAt(i, new THREE.Matrix4().compose(n.clone().multiplyScalar(1.53), new THREE.Quaternion().setFromUnitVectors(Z, n), new THREE.Vector3(1, 1, 1)));
    });

    this.root.add(this.bodies, this.tiles, caps, this.hintGroup);
    this.root.quaternion.copy(this.current);
    this.scene.add(this.root);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(this.canvas);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // El cubo cabe a lo ancho y a lo alto, sin cortarse en pantallas angostas.
    const fit = 25;
    const vfovForWidth = (2 * Math.atan(Math.tan((fit * Math.PI) / 360) / this.camera.aspect) * 180) / Math.PI;
    this.camera.fov = Math.max(fit, vfovForWidth);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  // ---------- Estado y giros ----------

  setState(s: string) {
    while (this.anims.length) this.endAnim(this.anims[0]);
    this.state = this.finalState = s;
    this.paint();
  }

  /**
   * `pair`: true/false si ya se sabe si este giro forma una capa del medio con el anterior
   * (repeticiones); sin indicar, se decide por la hora de llegada (en vivo).
   */
  pushMove(move: string, next: string, pair?: boolean) {
    const p = parseMove(move);
    if (!p) return;
    const nowMs = performance.now();
    const prev = this.lastPush;
    const slice = !!prev && !prev.paired && isSlicePair(prev.move, move) &&
      (pair ?? nowMs - prev.at <= SLICE_WINDOW);
    const isPair = this.compensate && slice;
    this.lastPush = { move, at: nowMs, paired: slice };
    if (isPair) {
      this.finishSlice();
      this.sliceAnim = { base: this.sliceQ.clone(), move, t0: -1, dur: 90 };
    } else if (slice && !this.manual) {
      // Con giroscopio: se compensa de inmediato y se mide si el sensor también vio girar
      // el centro. Si lo vio, la compensación se desvanece; si no, se queda.
      const q = compensation(move, 1);
      const sinH = Math.hypot(q.x, q.y, q.z);
      const axis = new THREE.Vector3(q.x, q.y, q.z).divideScalar(sinH || 1);
      this.gyroSlices.push({ axis, angle: 2 * Math.atan2(sinH, q.w), t0: -1, born: nowMs, m0: this.motion.clone() });
    }
    const n = NORMAL[p.face];
    // Un giro de la misma capa o de otro eje termina al instante; las capas paralelas
    // (L y R en un M, U y D en un E) siguen girando juntas.
    for (const a of [...this.anims]) {
      const m = NORMAL[a.face];
      const opposite = m[0] * n[0] + m[1] * n[1] + m[2] * n[2] === -1;
      if (!opposite) this.endAnim(a);
    }
    const inLayer = (c: V3) => c[0] * n[0] + c[1] * n[1] + c[2] * n[2] === 1;
    this.anims.push({
      face: p.face, quarters: p.quarters, move, t0: -1,
      dur: Math.abs(p.quarters) === 2 ? 130 : 90,
      bodies: this.bodyCell.map((c, i) => (inLayer(c) ? i : -1)).filter((i) => i >= 0),
      tiles: this.tileCell.map((c, i) => (inLayer(c) ? i : -1)).filter((i) => i >= 0),
    });
    this.finalState = next;
    this.dirty = true;
  }

  private paint() {
    for (let i = 0; i < 54; i++) this.tiles.setColorAt(i, this.tmpC.set(FACE_COLORS[this.state[i]]));
    this.tiles.instanceColor!.needsUpdate = true;
    this.dirty = true;
  }

  private applyLayer(face: Face, bodies: number[], tiles: number[], angle: number) {
    const n = NORMAL[face];
    this.tmpQ.setFromAxisAngle(new THREE.Vector3(...n), angle);
    const R = new THREE.Matrix4().makeRotationFromQuaternion(this.tmpQ);
    for (const i of bodies) this.bodies.setMatrixAt(i, this.tmpM.multiplyMatrices(R, this.bodyBase[i]));
    for (const i of tiles) this.tiles.setMatrixAt(i, this.tmpM.multiplyMatrices(R, this.tileBase[i]));
    this.bodies.instanceMatrix.needsUpdate = true;
    this.tiles.instanceMatrix.needsUpdate = true;
  }

  private endAnim(a: Anim) {
    for (const i of a.bodies) this.bodies.setMatrixAt(i, this.bodyBase[i]);
    for (const i of a.tiles) this.tiles.setMatrixAt(i, this.tileBase[i]);
    this.bodies.instanceMatrix.needsUpdate = true;
    this.tiles.instanceMatrix.needsUpdate = true;
    this.anims = this.anims.filter((x) => x !== a);
    // Las capas que siguen girando son independientes, así que solo se aplica este giro.
    this.state = this.anims.length ? applyMove(this.state, parseMove(a.move)!) : this.finalState;
    this.paint();
  }

  private finishSlice() {
    if (!this.sliceAnim) return;
    this.sliceQ.copy(this.sliceAnim.base).multiply(compensation(this.sliceAnim.move));
    this.sliceAnim = null;
    this.dirty = true;
  }

  /** Activa o quita la compensación (con giroscopio no hace falta: él mide ese giro). */
  setCompensate(on: boolean) {
    this.compensate = on;
    if (!on) this.resetSlice();
  }

  /** Quita la compensación acumulada (nueva mezcla, cubo marcado como resuelto…). */
  resetSlice() { this.sliceAnim = null; this.gyroSlices = []; this.gsQ.identity(); this.sliceQ.identity(); this.lastPush = null; this.dirty = true; }

  setSlice(q: THREE.Quaternion) { this.sliceAnim = null; this.sliceQ.copy(q); this.lastPush = null; this.dirty = true; }

  // ---------- Dibujo cuadro por cuadro (para videos) ----------

  setRenderSize(w: number, h: number) {
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const fit = 25;
    const v = (2 * Math.atan(Math.tan((fit * Math.PI) / 360) / this.camera.aspect) * 180) / Math.PI;
    this.camera.fov = Math.max(fit, v);
    this.camera.updateProjectionMatrix();
  }

  /** Dibuja ya un estado con capas a medio girar: [cara, ángulo en radianes]. */
  renderPose(state: string, turning: [Face, number][], slice?: THREE.Quaternion, orient?: THREE.Quaternion) {
    for (let i = 0; i < 26; i++) this.bodies.setMatrixAt(i, this.bodyBase[i]);
    for (let i = 0; i < 54; i++) this.tiles.setMatrixAt(i, this.tileBase[i]);
    this.state = state;
    this.paint();
    for (const [face, angle] of turning) {
      const n = NORMAL[face];
      const inLayer = (c: V3) => c[0] * n[0] + c[1] * n[1] + c[2] * n[2] === 1;
      this.applyLayer(face,
        this.bodyCell.map((c, i) => (inLayer(c) ? i : -1)).filter((i) => i >= 0),
        this.tileCell.map((c, i) => (inLayer(c) ? i : -1)).filter((i) => i >= 0), angle);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.tiles.instanceMatrix.needsUpdate = true;
    if (orient) this.root.quaternion.copy(this.adjust).multiply(HOME).multiply(this.frame).multiply(orient);
    else this.root.quaternion.copy(this.current);
    if (slice) this.root.quaternion.multiply(slice);
    this.renderer.render(this.scene, this.camera);
  }

  // ---------- Orientación ----------

  /*
   * Orientación que se ve = ajuste del dedo × vista de inicio × cara elegida arriba/al frente × movimiento real.
   * - frame: qué color va arriba y al frente (Ajustes).
   * - adjust: pequeños giros con el dedo, también con el giroscopio encendido.
   * - motion: lo que mide el giroscopio desde que se alineó.
   */
  private frame = new THREE.Quaternion();
  private adjust = new THREE.Quaternion();
  private motion = new THREE.Quaternion();

  private recompute() {
    this.target.copy(this.adjust).multiply(HOME).multiply(this.frame).multiply(this.motion);
    this.dirty = true;
  }

  setOrientation(q: THREE.Quaternion) { this.motion.copy(q); this.recompute(); }

  /** Vuelve a la vista inicial (quita el giroscopio y el ajuste del dedo). */
  resetOrientation() { this.motion.identity(); this.adjust.identity(); this.recompute(); }

  /** Quita solo el ajuste del dedo. */
  resetAdjust() { this.adjust.identity(); this.recompute(); }

  setFrame(q: THREE.Quaternion) { this.frame.copy(q); this.recompute(); }

  getView() { return { frame: this.frame.clone(), adjust: this.adjust.clone() }; }

  /** Vista fija, sin suavizado (repeticiones y videos). */
  setFixedView(v: { frame: THREE.Quaternion; adjust: THREE.Quaternion }) {
    this.frame.copy(v.frame); this.adjust.copy(v.adjust); this.motion.identity();
    this.recompute();
    this.current.copy(this.target);
  }

  /** Giro rápido de la vista: horizontal (alrededor del eje vertical de la pantalla) o vertical. */
  private viewAnim: { from: THREE.Quaternion; to: THREE.Quaternion; t0: number } | null = null;
  turnView(dir: 'h' | 'v', deg: number) {
    const base = this.viewAnim ? this.viewAnim.to : this.adjust;
    const rad = THREE.MathUtils.degToRad(deg);
    let to: THREE.Quaternion;
    if (dir === 'h') {
      // Alrededor del eje vertical del propio cubo (como un giro y): la cara de arriba se queda arriba
      to = base.clone().multiply(HOME).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rad)).multiply(HOME.clone().invert());
    } else {
      // Alrededor del eje horizontal de la pantalla: lo de enfrente sube o baja
      to = base.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rad));
    }
    this.viewAnim = { from: this.adjust.clone(), to, t0: -1 };
    this.dirty = true;
  }
  /** Avanza el giro de vista; true mientras sigue animando. */
  stepView(now = performance.now()): boolean {
    const a = this.viewAnim; if (!a) return false;
    if (a.t0 < 0) a.t0 = now;
    const t = Math.min(1, (now - a.t0) / 280);
    const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    this.adjust.slerpQuaternions(a.from, a.to, e);
    this.recompute(); this.current.copy(this.target);
    if (this.hint) this.updateHint();
    if (t >= 1) this.viewAnim = null;
    this.dirty = true;
    return true;
  }
  get viewAnimating() { return !!this.viewAnim; }

  dragBy(dx: number, dy: number) {
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx * 0.01);
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * 0.01);
    this.adjust.premultiply(qx).premultiply(qy);
    this.recompute();
    this.current.copy(this.target);
    if (this.hint) this.updateHint();
  }

  // ---------- Flecha de la mezcla ----------

  /** Muestra dónde y hacia dónde girar. `move` como "R", "R'" o "R2"; null la quita. */
  setHint(move: string | null) {
    const p = move ? parseMove(move) : null;
    this.hint = p ? { move: move!, quarters: p.quarters, face: p.face } : null;
    this.hintKey = '';
    this.updateHint();
  }

  /** Qué tanto mira una cara hacia la cámara (1 = de frente). */
  private facing(f: Face) {
    return new THREE.Vector3(...NORMAL[f]).applyQuaternion(this.tmpRoot.copy(this.current).multiply(this.sliceQ)).z;
  }

  private updateHint() {
    if (!this.hint) {
      if (this.hintGroup.children.length) { this.clearHint(); this.dirty = true; }
      return;
    }
    const { face, quarters } = this.hint;
    const own = this.facing(face);
    let place: Face = face;
    if (own < 0.3) {
      // La cara no se ve: la flecha va en la franja de esa capa sobre la cara vecina más visible.
      const n = NORMAL[face];
      let best = -2;
      for (const f of ['U', 'R', 'F', 'D', 'L', 'B'] as Face[]) {
        const m = NORMAL[f];
        if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] !== 0) continue;
        const v = this.facing(f);
        if (v > best) { best = v; place = f; }
      }
    }
    const key = `${this.hint.move}|${place}`;
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.clearHint();

    const fill = new THREE.MeshBasicMaterial({ color: 0x0f1720, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
    const edge = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const half = Math.abs(quarters) === 2;
    const dir = quarters < 0 ? 1 : -1; // horario visto desde afuera = ángulo negativo
    const nM = new THREE.Vector3(...NORMAL[face]);

    const add = (shapes: THREE.Shape[], outline: THREE.Shape[], basis: THREE.Matrix4, pos: THREE.Vector3) => {
      const g = new THREE.Group();
      outline.forEach((s) => g.add(new THREE.Mesh(new THREE.ShapeGeometry(s, 8), edge)));
      shapes.forEach((s) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 8), fill); m.position.z = 0.004; g.add(m); });
      g.quaternion.setFromRotationMatrix(basis);
      g.position.copy(pos);
      this.hintGroup.add(g);
    };

    if (place === face) {
      const ax = new THREE.Vector3(...(Math.abs(nM.y) > 0.5 ? [1, 0, 0] : [0, 1, 0]) as V3);
      const yv = ax.clone().cross(nM).negate().normalize();
      const xv = yv.clone().cross(nM).normalize();
      const basis = new THREE.Matrix4().makeBasis(xv, yv, nM);
      const sweep = half ? Math.PI * 1.55 : Math.PI * 1.05;
      add(arcArrow(0.95, 0.17, sweep, dir, 0.5, 0.42, half), arcArrow(0.95, 0.29, sweep + 0.12, dir, 0.66, 0.5, false),
        basis, nM.clone().multiplyScalar(1.535));
    } else {
      const nA = new THREE.Vector3(...NORMAL[place]);
      const r = nA.clone().multiplyScalar(1.535).add(nM.clone());
      const omega = nM.clone().multiplyScalar(dir);
      const v = omega.clone().cross(r).projectOnPlane(nA).normalize();
      const yv = nA.clone().cross(v).normalize();
      const basis = new THREE.Matrix4().makeBasis(v, yv, nA);
      const shapes = [straightArrow(2.5, 0.2, 0.56, 0.46)];
      if (half) {
        // Segunda punta: giro doble
        const h = new THREE.Shape();
        const x0 = 2.5 / 2 - 0.46 - 0.42;
        h.moveTo(x0, -0.28); h.lineTo(x0 + 0.46, 0); h.lineTo(x0, 0.28); h.closePath();
        shapes.push(h);
      }
      add(shapes, [straightArrow(2.62, 0.32, 0.74, 0.56)], basis, r);
    }
    this.dirty = true;
  }

  private clearHint() {
    for (const g of [...this.hintGroup.children]) {
      g.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });
      this.hintGroup.remove(g);
    }
  }

  // ---------- Bucle ----------

  private loop(now: number) {
    this.raf = requestAnimationFrame(this.loop);
    const visible = this.canvas.isConnected && this.canvas.clientWidth > 0;
    const dt = this.lastFrame ? Math.min(100, now - this.lastFrame) : 16;
    let sliceNow = this.sliceQ;
    if (this.sliceAnim && !this.manual) {
      const sa = this.sliceAnim;
      if (sa.t0 < 0) sa.t0 = now;
      const t = Math.min(1, Math.max(0, (now - sa.t0) / sa.dur));
      if (t >= 1) { this.finishSlice(); sliceNow = this.sliceQ; }
      else sliceNow = sa.base.clone().multiply(compensation(sa.move, 1 - Math.pow(1 - t, 3)));
      this.dirty = true;
    }
    this.lastFrame = now;
    if (this.gyroSlices.length) { this.stepGyroSlices(now); this.dirty = true; }

    this.stepView(now);
    if (this.manual) return;
    for (const a of [...this.anims]) {
      // El reloj de cada giro empieza en el cuadro en que se dibuja por primera vez,
      // así el avance nunca es negativo (eso hacía "volar" las piezas en los M).
      if (a.t0 < 0) a.t0 = now;
      const t = Math.min(1, Math.max(0, (now - a.t0) / a.dur));
      const e = 1 - Math.pow(1 - t, 3);
      if (t >= 1) this.endAnim(a);
      else this.applyLayer(a.face, a.bodies, a.tiles, -a.quarters * (Math.PI / 2) * e);
      this.dirty = true;
    }
    if (this.current.angleTo(this.target) > 0.0005) {
      this.current.slerp(this.target, 1 - Math.exp(-dt / 25));
      this.dirty = true;
      if (this.hint) this.updateHint();
    }
    if (this.dirty && visible) {
      this.root.quaternion.copy(this.current).multiply(sliceNow).multiply(this.gsQ);
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
      this.afterRender?.(this.canvas);
    }
  }

  private stepGyroSlices(now: number) {
    this.gsQ.identity();
    const keep: typeof this.gyroSlices = [];
    for (const g of this.gyroSlices) {
      if (g.t0 < 0) g.t0 = now;
      const t = Math.min(1, (now - g.t0) / 90);
      const e = 1 - Math.pow(1 - t, 3);
      // Cuánto giró el sensor alrededor de ese eje desde el giro (0 = nada, 1 = todo)
      const d = this.gsTmp.copy(g.m0).invert().multiply(this.motion);
      let th = 2 * Math.atan2(d.x * g.axis.x + d.y * g.axis.y + d.z * g.axis.z, d.w);
      if (th > Math.PI) th -= 2 * Math.PI; else if (th < -Math.PI) th += 2 * Math.PI;
      const r = Math.max(0, Math.min(1, th / g.angle));
      const age = now - g.born;
      if (age > 1500 && r > 0.5) continue;                 // el sensor lo midió: ya no hace falta
      if (age > 700 && r <= 0.15) {                        // el sensor no lo vio: queda fijo
        this.sliceQ.multiply(new THREE.Quaternion().setFromAxisAngle(g.axis, g.angle));
        continue;
      }
      this.gsQ.multiply(new THREE.Quaternion().setFromAxisAngle(g.axis, g.angle * (e - r)));
      keep.push(g);
    }
    this.gyroSlices = keep;
  }

  /** Se llama justo después de cada dibujo (para copiar el cuadro a la grabación). */
  afterRender: ((c: HTMLCanvasElement) => void) | null = null;

  /** Fuerza un dibujo en el siguiente cuadro. */
  touch() { this.dirty = true; }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.renderer.dispose();
  }
}
