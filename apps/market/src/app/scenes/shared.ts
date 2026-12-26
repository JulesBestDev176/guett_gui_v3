import { COLORS } from '../core/market';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** Couleur entre deux étapes d'une boucle : passage progressif, jamais de saut. */
export function blend(colors: string[], t: number): string {
  const n = colors.length;
  const i = Math.floor(t);
  const a = channels(colors[((i % n) + n) % n]!);
  const b = channels(colors[(((i + 1) % n) + n) % n]!);
  const u = t - i;
  const k = u * u * (3 - 2 * u);
  return `rgb(${a.map((v, c) => Math.round(v + (b[c]! - v) * k)).join()})`;
}

export const CLOUD = '<path d="M30 72C2 72 2 40 30 40C32 14 74 6 86 30C104 8 146 18 144 44C178 38 186 72 158 72Z" fill="#fff"/>';
const HILL = 'M0 760C180 610 380 600 620 690C860 780 1060 560 1330 590C1500 610 1600 690 1700 760V900H0Z';
const TREES = [[210, 640, 1], [300, 628, 0.7], [980, 668, 0.8], [1290, 588, 1.1], [1400, 594, 0.75]]
  .map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-5 10V-40H5V10Z"/><path d="M-60 -38C-54 -78 -20 -92 4 -90C40 -90 58 -66 60 -38C30 -30 -30 -30 -60 -38Z"/></g>`).join('');

/** Collines au loin, répétées pour défiler sans fin. */
export const hills = (y: number, treeOpacity: number) => [0, 1, 2, 3].map((i) => `<g transform="translate(${i * 1700} ${y})"><path d="${HILL}"/><g fill="#0b3d2a" opacity="${treeOpacity}">${TREES}</g></g>`).join('');
export const SKIES = [COLORS.sky, COLORS.sun, COLORS.coral, COLORS.rose];

export const one = (root: ParentNode, selector: string) => root.querySelector<SVGElement>(selector)!;
export const fixed = (n: number) => n.toFixed(1);

/** Boucle d'animation arrêtée quand la scène n'est pas à l'écran ; renvoie de quoi tout débrancher. */
export function animate(scene: Element, resized: Element, onResize: () => void, frame: (dt: number) => void): () => void {
  let visible = true;
  let last = 0;
  let id = 0;
  const loop = (t: number) => {
    id = requestAnimationFrame(loop);
    const dt = Math.min(60, t - (last || t));
    last = t;
    if (visible) frame(dt);
  };
  const size = new ResizeObserver(onResize);
  const seen = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; });
  size.observe(resized);
  seen.observe(scene);
  id = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(id); size.disconnect(); seen.disconnect(); };
}
