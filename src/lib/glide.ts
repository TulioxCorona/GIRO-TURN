// Resaltado que se desliza entre opciones (pestañas, selectores de dos o tres opciones).
// Uso: <div use:glide> o <div use:glide={{ kind: 'line' }}> con botones hijos; el activo
// se reconoce por la clase "on" o por aria-current / aria-selected / aria-pressed.

export interface GlideOpts { kind?: 'pill' | 'line' | 'soft' }

const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function glide(node: HTMLElement, opts: GlideOpts = {}) {
  let kind = opts.kind ?? 'pill';
  const bar = document.createElement('span');
  bar.className = `glide glide-${kind}`;
  bar.setAttribute('aria-hidden', 'true');
  node.classList.add('has-glide');
  if (getComputedStyle(node).position === 'static') node.style.position = 'relative';
  node.prepend(bar);
  let first = true;

  const active = (): HTMLElement | null =>
    (Array.from(node.children) as HTMLElement[]).find((el) =>
      el !== bar && (el.classList.contains('on') || el.getAttribute('aria-current') === 'true' ||
        el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-pressed') === 'true')) ?? null;

  function place() {
    const el = active();
    if (!el) { bar.style.opacity = '0'; return; }
    const r = el.getBoundingClientRect(), p = node.getBoundingClientRect();
    const x = r.left - p.left + node.scrollLeft, y = r.top - p.top + node.scrollTop;
    // La primera vez aparece ya en su lugar; después se desliza
    bar.style.transition = first || reduce() ? 'none' : '';
    bar.style.opacity = '1';
    if (kind === 'line') {
      bar.style.transform = `translateX(${x}px)`;
      bar.style.width = `${r.width}px`;
    } else {
      bar.style.transform = `translate(${x}px, ${y}px)`;
      bar.style.width = `${r.width}px`;
      bar.style.height = `${r.height}px`;
    }
    first = false;
  }

  const mo = new MutationObserver(() => requestAnimationFrame(place));
  mo.observe(node, { subtree: true, attributes: true, attributeFilter: ['class', 'aria-current', 'aria-selected', 'aria-pressed'], childList: true });
  const ro = new ResizeObserver(() => { first = true; place(); });
  ro.observe(node);
  requestAnimationFrame(place);

  return {
    update(o: GlideOpts = {}) { kind = o.kind ?? 'pill'; bar.className = `glide glide-${kind}`; place(); },
    destroy() { mo.disconnect(); ro.disconnect(); bar.remove(); node.classList.remove('has-glide'); },
  };
}
