// Optional browser entry. The default controls keep using precomputed filters.
// Reuse the same distance field as build-glass.mjs, keeping CSS highlights.
import { glassSurfaceDefaults } from './glass-schema.js';
import { resolveGlassShape } from './glass-shape.js';
import { glassDisplacementField, glassDisplacementScale, glassMapSize } from './glass-optics.js';

const svg = (tag, attrs) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};
let serial = 0;

function displacement(shape, optics) {
  const [width, height] = glassMapSize(shape, 256);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const pixels = glassDisplacementField(shape, optics, width, height);
  ctx.putImageData(new ImageData(pixels, width, height), 0, 0);
  return canvas.toDataURL();
}

/** Attach to an Auto Capsule or GlassPanel. Call the returned disposer before unmount. */
export function attachRefraction(surface) {
  if (!surface.matches('.c-capsule, .c-glass-panel') || surface.hasAttribute('data-glass')) {
    throw new TypeError('Expected an Auto .c-capsule or .c-glass-panel');
  }
  if (surface.hasAttribute('data-gd-responsive')) throw new Error('Refraction already attached');
  if (!window.ResizeObserver || !CSS.supports('backdrop-filter', 'url(#gd)')) return () => {};

  const capsule = surface.classList.contains('c-capsule');
  const optics = glassSurfaceDefaults(capsule ? 'capsule' : 'panel');
  let id;
  do { id = 'gd-responsive-' + ++serial; } while (document.getElementById(id));
  const sprite = svg('svg', { width: 0, height: 0, 'aria-hidden': true });
  sprite.style.position = 'absolute';
  const filter = svg('filter', {
    id, x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB',
  });
  sprite.append(filter);
  const reduce = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)');
  const mode = document.documentElement;
  let timer;
  let active = true;
  function reset() {
    clearTimeout(timer);
    surface.style.removeProperty('--gd-refraction');
    filter.replaceChildren();
  }
  function paint() {
    if (!active || !surface.isConnected || reduce.matches || surface.closest('[data-gd-solid]') ||
        ['blur', 'solid'].includes(mode.dataset.gdEffects)) return;
    // Layout pixels, not the transformed size of a hovered or zoomed element.
    const w = surface.offsetWidth, h = surface.offsetHeight;
    if (!w || !h) return;
    const radius = capsule ? h / 2 : parseFloat(getComputedStyle(surface).borderTopLeftRadius);
    const shape = resolveGlassShape({ w, h, radius, cornerK: optics.cornerK });
    const href = displacement(shape, optics);
    if (!href) return;
    filter.replaceChildren(
      svg('feImage', { href, width: w, height: h, preserveAspectRatio: 'none', result: 'map' }),
      svg('feDisplacementMap', {
        in: 'SourceGraphic', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G',
        scale: glassDisplacementScale(optics.amount, optics.band),
      }),
    );
    surface.style.setProperty('--gd-refraction', 'url(#' + id + ')');
  }
  // Keep the CSS material during continuous resize, never stretch an old map.
  function schedule() {
    if (!active) return;
    reset();
    timer = setTimeout(paint, 80);
  }
  document.body.append(sprite);
  surface.dataset.gdResponsive = id;
  const resize = new ResizeObserver(schedule);
  resize.observe(surface, { box: 'border-box' });
  const effects = new MutationObserver(schedule);
  for (let node = surface; node; node = node.parentElement) {
    effects.observe(node, { attributeFilter: ['data-gd-effects', 'data-gd-solid', 'data-corner'] });
  }
  reduce.addEventListener('change', schedule);
  return () => {
    if (!active) return;
    active = false;
    resize.disconnect();
    effects.disconnect();
    reduce.removeEventListener('change', schedule);
    reset();
    delete surface.dataset.gdResponsive;
    sprite.remove();
  };
}
