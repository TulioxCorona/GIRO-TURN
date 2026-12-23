// Deslizar de lado para cambiar de pestaña. La pantalla sigue al dedo y, si la sueltas a medio camino, regresa.
// No se activa sobre lo que ya usa ese movimiento: el cubo 3D, las gráficas, las tiras que se
// desplazan de lado, los controles deslizantes ni nada que esté encima (paneles y prácticas).
export interface SwipeOpts {
  /** ¿Se puede cambiar ahora? (no mientras corre el tiempo) */
  allowed: () => boolean;
  /** ¿Hay pestaña hacia ese lado? 1 = siguiente, -1 = anterior. */
  has: (dir: 1 | -1) => boolean;
  go: (dir: 1 | -1) => void;
  /** La pantalla que se mueve con el dedo. */
  pane: () => HTMLElement | null;
  /** Se reconoció el deslizamiento: lo que hubiera empezado a hacer el toque se cancela. */
  claim?: () => void;
}

const SLOP = 9;

function blocked(target: EventTarget | null, root: HTMLElement): boolean {
  for (let el = target as HTMLElement | null; el && el !== root; el = el.parentElement) {
    if (el.matches('input, select, textarea, [data-noswipe]')) return true;
    if (el.dataset?.swipe === 'on') return false;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || (cs.touchAction !== 'auto' && cs.touchAction !== 'manipulation')) return true;
    if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) return true;
  }
  return false;
}

export function swipe(root: HTMLElement, opts: SwipeOpts) {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let x0 = 0, y0 = 0, dx = 0, state: 'off' | 'maybe' | 'on' = 'off';
  let pane: HTMLElement | null = null;
  let trail: { x: number; t: number }[] = [];

  const paint = () => {
    if (!pane || still) return;
    const w = root.clientWidth || 1, dir = dx < 0 ? 1 : -1;
    // En las orillas (no hay más pestañas) solo cede un poco
    const move = opts.has(dir) ? dx * 0.55 : Math.sign(dx) * Math.min(26, Math.abs(dx) * 0.14);
    pane.style.transform = `translate3d(${move}px, 0, 0)`;
    pane.style.opacity = opts.has(dir) ? String(1 - Math.min(0.5, (Math.abs(dx) / w) * 0.8)) : '';
  };
  const clear = (p: HTMLElement | null) => { if (p) { p.style.transform = ''; p.style.opacity = ''; p.style.transition = ''; p.style.willChange = ''; } };
  const back = () => {
    const p = pane;
    if (!p || still) { clear(p); return; }
    p.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1), opacity .22s';
    p.style.transform = 'translate3d(0,0,0)'; p.style.opacity = '1';
    setTimeout(() => { if (state === 'off') clear(p); }, 240);
  };

  function start(e: TouchEvent) {
    if (state === 'on') { state = 'off'; back(); return; }   // un segundo dedo lo cancela
    state = 'off';
    if (e.touches.length !== 1 || !opts.allowed() || blocked(e.target, root)) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0;
    trail = [{ x: x0, t: e.timeStamp }];
    state = 'maybe';
  }
  function move(e: TouchEvent) {
    if (state === 'off') return;
    const x = e.touches[0].clientX, ax = Math.abs(x - x0), ay = Math.abs(e.touches[0].clientY - y0);
    if (state === 'maybe') {
      if (ax < SLOP && ay < SLOP) return;
      // Se decide una sola vez: si va más hacia arriba o abajo, es para desplazar la lista
      if (ax < ay * 1.25 || !opts.allowed() || !e.cancelable) { state = 'off'; return; }
      state = 'on';
      clear(pane);
      pane = opts.pane();
      if (pane && !still) { pane.style.transition = 'none'; pane.style.willChange = 'transform, opacity'; }
      opts.claim?.();
      x0 = x;   // arranca suave desde donde se reconoció
    }
    e.preventDefault();   // así ni se desplaza la lista ni cuenta como toque en un botón
    dx = x - x0;
    trail.push({ x, t: e.timeStamp });
    while (trail.length > 2 && e.timeStamp - trail[0].t > 100) trail.shift();
    paint();
  }
  function end(e: TouchEvent) {
    if (state !== 'on') { state = 'off'; return; }
    state = 'off';
    if (e.type === 'touchend') e.preventDefault();
    const a = trail[0], b = trail[trail.length - 1];
    const v = e.timeStamp - b.t < 80 && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;   // px por ms al soltar
    const w = root.clientWidth || 1, dir: 1 | -1 = dx < 0 ? 1 : -1;
    const far = Math.abs(dx) > Math.min(130, w * 0.26);
    const flick = Math.abs(v) > 0.35 && Math.sign(v) === Math.sign(dx) && Math.abs(dx) > 18;
    const undo = Math.sign(v) === -Math.sign(dx) && Math.abs(v) > 0.3;   // la regresaste
    if (e.type === 'touchend' && opts.has(dir) && opts.allowed() && (flick || (far && !undo))) { clear(pane); opts.go(dir); }
    else back();
  }
  root.addEventListener('touchstart', start, { passive: true });
  root.addEventListener('touchmove', move, { passive: false });
  root.addEventListener('touchend', end, { passive: false });
  root.addEventListener('touchcancel', end);
  return {
    destroy() {
      root.removeEventListener('touchstart', start); root.removeEventListener('touchmove', move);
      root.removeEventListener('touchend', end); root.removeEventListener('touchcancel', end);
    },
  };
}
