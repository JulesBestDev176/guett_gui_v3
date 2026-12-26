import type { ArtBook } from '../core/art';
import { animate, blend, calm, CLOUD, fixed, hills, one } from './shared';

/** Étape de la promenade : un décor (0 ferme, 1 pâturage, 2 marché, 3 ville) et la couleur du ciel. */
export interface Place {
  color: string;
  scene: number;
}
export interface HeroControl {
  goTo(index: number): void;
  play(on: boolean): void;
  destroy(): void;
}

const STRIDE = 330;
const STANCE = 0.58;
const WIDTH = 1700;
const HERE = 850;
const CLOUDS = [[40, 200, 1.5], [620, 290, 1], [1180, 180, 1.8], [1760, 300, 1.1], [2320, 210, 1.4], [2900, 270, 0.9]] as const;
const CLOUD_LOOP = 3500;

/** Deux os : renvoie le coude ou le genou. */
function bend(ax: number, ay: number, bx: number, by: number, l1: number, l2: number): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy) || 1;
  const d = Math.min(length, l1 + l2 - 0.5);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return [ax + (dx / length) * a + (dy / length) * h, ay + (dy / length) * a - (dx / length) * h];
}
/** Position du pied et angle de la chaussure selon la phase du pas. */
function foot(phase: number): [number, number, number] {
  const p = ((phase % 1) + 1) % 1;
  const m = (STRIDE * STANCE) / 2;
  if (p < STANCE) return [m - STRIDE * p, 0, 0];
  const u = (p - STANCE) / (1 - STANCE);
  return [-m + 2 * m * u * u * (3 - 2 * u), -46 * Math.sin(Math.PI * u), 34 * Math.sin(2 * Math.PI * u) * (u < 0.5 ? 1 : 0.7)];
}

/** Le fermier traverse les décors, suivi de sa poule ; le ciel et les nuages changent avec lui. */
export function mountHero(hero: HTMLElement, world: HTMLElement, places: Place[], book: ArtBook, onPlace: (index: number) => void): HeroControl {
  const n = places.length;
  const rank = (i: number) => ((i % n) + n) % n;
  world.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true" preserveAspectRatio="none" stroke-linejoin="round" stroke-linecap="round">
<circle data-sun cy="330" r="120" fill="#fff" opacity=".38"/><g data-clouds>${CLOUDS.map(([, , k]) => `<g opacity="${k > 1.2 ? 0.9 : 0.7}">${CLOUD}</g>`).join('')}</g>
<g data-far fill="#fff" opacity=".36">${hills(0, 0.45)}</g>
<rect data-ground x="-50" y="780" height="220" fill="#0b3d2a" opacity=".16"/><rect data-ground x="-50" y="838" height="160" fill="#0b3d2a" opacity=".1"/>
<g data-world>${'<use data-scene width="1700" height="900"/>'.repeat(5)}<ellipse data-shadow cy="816" rx="110" ry="12" fill="#0b3d2a" opacity=".28"/>${book.hen}<g data-walker><use data-face href="#farmer" x="-190" y="172" width="384" height="640"/>${book.farmer}</g></g></svg>`);
  const svg = one(world, 'svg');
  const q = (s: string) => one(svg, s);
  const [side, face, walker, basket, torso, shadow, follower, henBody, near, far] = ['#walker', '[data-face]', '[data-walker]', '[data-basket]', '[data-t]', '[data-shadow]', '#follower', '[data-pc]', '[data-world]', '[data-far]'].map(q) as [SVGElement, SVGElement, SVGElement, SVGElement, SVGElement, SVGElement, SVGElement, SVGElement, SVGElement, SVGElement];
  const clouds = [...q('[data-clouds]').children];
  const scenes = [...svg.querySelectorAll<SVGElement>('[data-scene]')];
  follower.style.display = '';
  const draw = (name: string, d: string) => { for (const k of [`${name}o`, name]) svg.querySelector(`[data-l="${k}"]`)?.setAttribute('d', d); };

  let view = 1800;
  let anchor = 0.5;
  let step = 0;
  let x = HERE;
  let camera = HERE;
  let hen = HERE - 150;
  let walk: { x0: number; c0: number; h0: number; to: number; d: number; dir: number; t: number; ms: number } | null = null;
  let rest = 1600;
  let playing = !calm.matches;
  let wind = 0;

  const place = () => {
    const cam = camera - view * anchor;
    near.setAttribute('transform', `translate(${fixed(-cam)} 0)`);
    far.setAttribute('transform', `translate(${fixed(-((((cam * 0.4) % WIDTH) + WIDTH) % WIDTH))} 0)`);
    hero.style.backgroundColor = blend(places.map((p) => p.color), (camera - HERE) / WIDTH);
    const first = Math.floor(cam / WIDTH) - (cam % WIDTH < 200 ? 1 : 0);
    for (let k = 0; k < 5; k++) {
      const i = first + k;
      const u = scenes[((i % 5) + 5) % 5]!;
      if (u.dataset['i'] === String(i)) continue;
      u.dataset['i'] = String(i);
      u.setAttribute('href', `#scene${places[rank(i)]!.scene}`);
      u.setAttribute('x', String(i * WIDTH));
    }
  };
  const resize = () => {
    const r = world.getBoundingClientRect();
    view = Math.max(420, (r.width / Math.max(1, r.height)) * 800);
    anchor = r.width < 760 ? 0.36 : 0.5;
    svg.setAttribute('viewBox', `0 130 ${fixed(view)} 800`);
    svg.querySelectorAll('[data-ground]').forEach((s) => s.setAttribute('width', String(view + 100)));
    q('[data-sun]').setAttribute('cx', String(view * 0.82));
    place();
  };
  const drift = () => CLOUDS.forEach(([a, b, k], i) => {
    const p = ((((a + wind * 0.022 * (0.6 + k * 0.4) - camera * 0.12) % CLOUD_LOOP) + CLOUD_LOOP) % CLOUD_LOOP) - 300;
    clouds[i]!.setAttribute('transform', `translate(${fixed(p)} ${b - 60 * k}) scale(${k})`);
  });
  /** Pose des jambes et des bras après `d` unités parcourues ; `k` amortit le départ et l'arrivée. */
  const stepLegs = (d: number, k: number) => {
    const phase = d / STRIDE;
    const dy = (9 + 7 * Math.cos(4 * Math.PI * (phase - 0.04))) * k;
    for (const [name, shift] of [['p', 0], ['l', 0.5]] as const) {
      const [fx, fy, r] = foot(phase + shift);
      const hy = 520 + dy;
      const ax = fx * k - 4;
      const ay = 772 + fy * k;
      const [gx, gy] = bend(0, hy, ax, ay, 130, 130);
      draw(`j${name}`, `M0 ${fixed(hy - 6)}L${fixed(gx)} ${fixed(gy)}L${fixed(ax)} ${fixed(ay)}`);
      q(`[data-b="${name}"]`).setAttribute('transform', `translate(${fixed(ax)} ${fixed(ay)}) rotate(${fixed(r * k)})`);
      const carries = name === 'p';
      const swing = Math.sin(2 * Math.PI * (phase + shift + 0.27)) * k * (carries ? 0.16 : 0.52);
      const a1 = swing - (carries ? 0.05 : 0);
      const a2 = a1 + (carries ? 0.55 : 0.4 + 0.25 * Math.max(0, swing));
      const ey0 = 376 + dy;
      const [ex, ey] = [Math.sin(a1) * 66, ey0 + Math.cos(a1) * 66];
      const [wx, wy] = [ex + Math.sin(a2) * 62, ey + Math.cos(a2) * 62];
      const hand = `translate(${fixed(wx + Math.sin(a2) * 24)} ${fixed(wy + Math.cos(a2) * 24)})`;
      draw(`b${name}`, `M0 ${fixed(ey0)}L${fixed(ex)} ${fixed(ey)}L${fixed(wx)} ${fixed(wy)}`);
      q(`[data-m="${name}"]`).setAttribute('transform', hand);
      if (carries) basket.setAttribute('transform', `${hand} rotate(${fixed(-swing * 32)})`);
    }
    torso.setAttribute('transform', `translate(0 ${fixed(dy)}) rotate(${fixed(2.5 * k)} 0 520)`);
  };
  const placeHen = (dir: number, d: number, k: number) => {
    follower.setAttribute('transform', `translate(${fixed(hen)} 818) scale(${1.25 * dir} 1.25)`);
    const s = Math.sin(d / 14) * k;
    henBody.setAttribute('transform', `translate(0 ${fixed(-Math.abs(s) * 5)}) rotate(${fixed(s * 3)})`);
    for (const [name, v, b] of [['q1', s, -8], ['q2', -s, 8]] as const) {
      const fx = b + v * 15;
      const fy = -Math.max(0, v) * 9;
      draw(name, `M${b} -36L${fixed(fx)} ${fixed(fy)}M${fixed(fx - 7)} ${fixed(fy)}H${fixed(fx + 11)}`);
    }
  };
  const stand = () => {
    walk = null;
    rest = 3400;
    side.style.display = 'none';
    face.style.display = '';
    walker.setAttribute('transform', `translate(${fixed(x)} 0)`);
    shadow.setAttribute('cx', String(x));
    placeHen(1, 0, 0);
    place();
    onPlace(rank(step));
  };
  const go = (to: number) => {
    if (to === step && !walk) return;
    step = to;
    const target = to * WIDTH + HERE;
    onPlace(rank(to));
    if (calm.matches) {
      x = camera = target;
      hen = target - 150;
      return stand();
    }
    side.style.display = '';
    face.style.display = 'none';
    const d = Math.abs(target - x);
    walk = { x0: x, c0: camera, h0: hen, to: target, d, dir: Math.sign(target - x) || 1, t: 0, ms: Math.min(8200, 900 + d * 2.5) };
  };
  const advance = (m: NonNullable<typeof walk>, dt: number) => {
    m.t += dt;
    const u = Math.min(1, m.t / m.ms);
    const r = 0.14;
    const v = 1 / (1 - r);
    const s = u < r ? (v * u * u) / (2 * r) : u > 1 - r ? 1 - (v * (1 - u) ** 2) / (2 * r) : v * (u - r / 2);
    const smooth = u ** 3 * (u * (6 * u - 15) + 10);
    const k = Math.min(1, u / 0.08, (1 - u) / 0.08);
    const late = Math.max(0, (u - 0.05) / 0.95);
    x = m.x0 + (m.to - m.x0) * s;
    camera = m.c0 + (m.to - m.c0) * (s * 0.45 + smooth * 0.55);
    hen = m.h0 + (m.to - 150 - m.h0) * (late * late * (3 - 2 * late) * 0.35 + s * 0.65);
    walker.setAttribute('transform', `translate(${fixed(x)} 0) scale(${m.dir} 1)`);
    shadow.setAttribute('cx', fixed(x));
    stepLegs(m.d * s, k);
    placeHen(m.dir, Math.abs(hen - m.h0), k);
    place();
    if (u >= 1) stand();
  };

  stepLegs(0, 0);
  resize();
  drift();
  stand();
  const stop = animate(hero, world, resize, (dt) => {
    if (!calm.matches) { wind += dt; drift(); }
    if (walk) advance(walk, dt);
    else if (playing && n > 1 && (rest -= dt) < 0) go(step + 1);
  });
  return {
    goTo(i) {
      let d = (i - rank(step) + n) % n;
      if (d > 1 && d === n - 1) d = -1;
      playing = false;
      go(step + d);
    },
    play(on) { playing = on; rest = 200; },
    destroy() { stop(); svg.remove(); },
  };
}
