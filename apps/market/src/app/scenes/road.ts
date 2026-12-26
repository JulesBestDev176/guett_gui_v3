import type { ArtBook } from '../core/art';
import { animate, blend, calm, CLOUD, hills, one, SKIES } from './shared';

/** La camionnette avance avec le défilement de la page, à travers le paysage. */
export function mountRoad(road: HTMLElement, scene: HTMLElement, book: ArtBook): () => void {
  scene.insertAdjacentHTML('beforeend', `<svg aria-hidden="true" preserveAspectRatio="none"><circle data-sun cy="190" r="86" fill="#fff" opacity=".5"/>
<g data-clouds>${[[100, 60, 1.6], [900, 130, 1.1], [1700, 50, 1.9], [2500, 120, 1.3]].map(([a, b, k]) => `<g transform="translate(${a} ${b}) scale(${k})" opacity=".85">${CLOUD}</g>`).join('')}</g>
<g data-far fill="#fff" opacity=".4">${hills(-180, 0.4)}</g><rect x="-20" y="582" width="9000" height="140" fill="#2f8f5b"/><g data-land stroke-linejoin="round" stroke-linecap="round">${book.landscape}</g>
<rect x="-20" y="612" width="9000" height="110" fill="#24332e"/><path data-dashes d="M0 662H9000" stroke="#fff" stroke-width="7" stroke-dasharray="70 60" opacity=".8"/>
<g data-truck stroke-linejoin="round" stroke-linecap="round"><g data-dust fill="#fff"><circle cx="-14" cy="190" r="9"/><circle cx="-36" cy="180" r="13"/><circle cx="-64" cy="186" r="8"/></g>${book.truck}</g></svg>`);
  const svg = one(scene, ':scope > svg');
  const q = (s: string) => one(svg, s);
  const [land, far, clouds, truck, dashes, dust, body] = ['[data-land]', '[data-far]', '[data-clouds]', '[data-truck]', '[data-dashes]', '[data-dust]', '[data-body]'].map(q) as [SVGElement, SVGElement, SVGElement, SVGElement, SVGElement, SVGElement, SVGElement];
  const wheels = svg.querySelectorAll('[data-wheel]');
  const words = [...road.querySelectorAll('li')];
  const marks = [...road.querySelectorAll<HTMLElement>('.progress i')];
  let view = 1600;
  let scale = 1.5;
  let p = 0;
  let drawn = -1;

  const resize = () => {
    const r = svg.getBoundingClientRect();
    view = (r.width / Math.max(1, r.height)) * 700;
    scale = Math.min(1.7, view / 420);
    svg.setAttribute('viewBox', `0 0 ${view.toFixed(1)} 700`);
    q('[data-sun]').setAttribute('cx', String(view * 0.8));
    drawn = -1;
  };
  const target = () => {
    const r = road.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
  };
  const draw = (speed: number) => {
    const d = p * (6700 - view * 0.3);
    const x = view * 0.06 + p * (view * 0.88 - 276 * scale) * 0.62;
    land.setAttribute('transform', `translate(${-d.toFixed(1)} 0)`);
    far.setAttribute('transform', `translate(${(-(d * 0.3) % 1700).toFixed(1)} 0)`);
    clouds.setAttribute('transform', `translate(${(-d * 0.12).toFixed(1)} 0)`);
    dashes.setAttribute('stroke-dashoffset', d.toFixed(1));
    truck.setAttribute('transform', `translate(${x.toFixed(1)} ${(690 - 222 * scale).toFixed(1)}) scale(${scale.toFixed(3)})`);
    body.setAttribute('transform', `translate(0 ${(Math.sin(d / 38) * Math.min(1, speed * 400) * 2.5).toFixed(2)})`);
    wheels.forEach((w) => w.setAttribute('transform', `rotate(${(((d + x) / (25 * scale)) * 57.3).toFixed(1)})`));
    dust.setAttribute('opacity', Math.min(0.8, speed * 260).toFixed(2));
    scene.style.backgroundColor = blend(SKIES, Math.min(2.999, p * 3));
    const now = Math.min(3, Math.floor(p * 4));
    words.forEach((w, i) => { w.classList.toggle('now', i === now); w.classList.toggle('past', i < now); });
    marks.forEach((m, i) => m.style.setProperty('--p', String(Math.min(1, Math.max(0, p * 4 - i)))));
  };
  resize();
  draw(0);
  const stop = animate(road, svg, resize, () => {
    const to = calm.matches ? 0.3 : target();
    const before = p;
    p += (to - p) * 0.14;
    if (Math.abs(to - p) < 0.0002) p = to;
    if (p !== drawn) { draw(Math.abs(p - before)); drawn = p; }
  });
  return () => { stop(); svg.remove(); };
}
