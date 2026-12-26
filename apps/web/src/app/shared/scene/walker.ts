/**
 * Fermier articulé d'un décor SVG : pieds posés au sol (cinématique inverse), caméra qui le suit et poule qui
 * trotte derrière. Le décor porte les repères `data-*` attendus (monde, héros, poses, membres).
 */
export interface Walker {
  /** Étape où se trouve le fermier (peut dépasser le nombre de scènes quand le monde boucle). */
  at(): number;
  goTo(step: number): void;
  /** Recule ou avance de quelques décors sans que cela se voie. */
  shift(scenes: number): void;
  enter(): void;
  enterFromRight(): void;
  leave(): void;
  stop(): void;
}

const STRIDE = 330;
const STANCE = 0.58;
const SCENES = 4;

const f1 = (n: number) => n.toFixed(1);

/** Deux os : renvoie le coude ou le genou, plié vers l'avant. */
function bend(ax: number, ay: number, bx: number, by: number, l1: number, l2: number): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy);
  const d = Math.min(length, l1 + l2 - 0.5);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / length;
  const uy = dy / length;
  return [ax + ux * a + uy * h, ay + uy * a - ux * h];
}

/** Position du pied et angle de la chaussure à un instant du pas : au sol, puis en l'air. */
function foot(phase: number): [number, number, number] {
  const p = ((phase % 1) + 1) % 1;
  const half = (STRIDE * STANCE) / 2;
  if (p < STANCE) return [half - STRIDE * p, 0, 0];
  const u = (p - STANCE) / (1 - STANCE);
  const e = u * u * (3 - 2 * u);
  return [-half + 2 * half * e, -46 * Math.sin(Math.PI * u), 34 * Math.sin(2 * Math.PI * u) * (u < 0.5 ? 1 : 0.7)];
}

export function createWalker(svg: SVGSVGElement, sceneWidth: number, places: readonly number[]): Walker {
  const all = (s: string) => [...svg.querySelectorAll<SVGElement>(s)];
  const one = (s: string): SVGElement => {
    const e = svg.querySelector<SVGElement>(s);
    if (!e) throw new Error(`Décor incomplet : ${s}`);
    return e;
  };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const world = one('[data-monde]');
  const far = one('[data-loin]');
  const clouds = one('[data-nuages]');
  const hero = one('[data-hero]');
  const side = one('[data-cote]');
  const basket = one('[data-panier]');
  const shadow = one('[data-ombre]');
  const hen = one('[data-poule]');
  const henBody = one('[data-pc]');
  const torso = one('[data-t]');
  const poses = all('[data-pose]');
  const onTable = all('[data-vente]');
  const placeOf = (i: number) => i * sceneWidth + (places[i] ?? places[i % places.length] ?? 0);

  let step = 0;
  let x = placeOf(0);
  let camera = 0;
  let henX = placeOf(0) - 120;
  let frame = 0;

  const show = (list: SVGElement[], visible: (n: number) => boolean) => list.forEach((g, n) => { g.style.display = visible(n) ? '' : 'none'; });
  const line = (name: string, d: string) => {
    for (const k of [`${name}o`, name]) svg.querySelector(`[data-l="${k}"]`)?.setAttribute('d', d);
  };
  const placeCamera = () => {
    world.setAttribute('transform', `translate(${f1(-camera)} 0)`);
    far.setAttribute('transform', `translate(${f1(-camera * 0.55)} 0)`);
    clouds.setAttribute('transform', `translate(${f1(-camera * 0.3)} 0)`);
  };

  const stride = (distance: number, k: number) => {
    const phase = distance / STRIDE;
    const dy = (9 + 7 * Math.cos(4 * Math.PI * (phase - 0.04))) * k;
    for (const [n, offset] of [['p', 0], ['l', 0.5]] as const) {
      const [fx, fy, r] = foot(phase + offset);
      const hipY = 520 + dy;
      const ax = fx * k - 4;
      const ay = 772 + fy * k;
      const [kx, ky] = bend(0, hipY, ax, ay, 130, 130);
      line(`j${n}`, `M0 ${f1(hipY - 6)}L${f1(kx)} ${f1(ky)}L${f1(ax)} ${f1(ay)}`);
      one(`[data-b="${n}"]`).setAttribute('transform', `translate(${f1(ax)} ${f1(ay)}) rotate(${f1(r * k)})`);

      const carries = n === 'p' && basket.style.display !== 'none';
      const swing = Math.sin(2 * Math.PI * (phase + offset + 0.27)) * k * (carries ? 0.16 : 0.52);
      const a1 = swing + (carries ? -0.05 : 0);
      const a2 = a1 + (carries ? 0.55 : 0.4 + 0.25 * Math.max(0, swing));
      const shoulderY = 376 + dy;
      const ex = Math.sin(a1) * 66;
      const ey = shoulderY + Math.cos(a1) * 66;
      const wx = ex + Math.sin(a2) * 62;
      const wy = ey + Math.cos(a2) * 62;
      line(`b${n}`, `M0 ${f1(shoulderY)}L${f1(ex)} ${f1(ey)}L${f1(wx)} ${f1(wy)}`);
      const hand = `translate(${f1(wx + Math.sin(a2) * 24)} ${f1(wy + Math.cos(a2) * 24)})`;
      one(`[data-m="${n}"]`).setAttribute('transform', hand);
      if (n === 'p') basket.setAttribute('transform', `${hand} rotate(${f1(-swing * 32)})`);
    }
    torso.setAttribute('transform', `translate(0 ${f1(dy)}) rotate(${f1(2.5 * k)} 0 520)`);
  };

  const placeHen = (dir: number, distance: number, k: number) => {
    hen.setAttribute('transform', `translate(${f1(henX - 46 * k * dir)} 800) scale(${dir} 1)`);
    const s = Math.sin(distance / 14) * k;
    henBody.setAttribute('transform', `translate(0 ${f1(-Math.abs(s) * 5)}) rotate(${f1(s * 3)})`);
    for (const [n, v, base] of [['q1', s, -8], ['q2', -s, 8]] as const) {
      const fx = base + v * 15;
      const fy = -Math.max(0, v) * 9;
      line(n, `M${base} -36L${f1(fx)} ${f1(fy)}M${f1(fx - 7)} ${f1(fy)}H${f1(fx + 11)}`);
    }
  };

  const stand = () => {
    side.style.display = 'none';
    show(poses, (n) => n === step % SCENES);
    show(onTable, () => step === 2);
    hen.style.display = step % SCENES === 0 ? 'none' : '';
    hero.setAttribute('transform', `translate(${f1(x)} 0)`);
    shadow.setAttribute('cx', f1(x));
    placeHen(1, 0, 0);
    placeCamera();
  };

  const halt = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const walk = (toX: number, toCamera: number, toHen: number, ms: number, carries: boolean, thenStand = true) => {
    const x0 = x;
    const c0 = camera;
    const h0 = henX;
    const dir = toX >= x0 ? 1 : -1;
    const distance = Math.abs(toX - x0);
    const t0 = performance.now();
    show(poses, () => false);
    show(onTable, () => false);
    basket.style.display = carries ? '' : 'none';
    side.style.display = '';
    hen.style.display = '';
    const tick = (now: number) => {
      const u = Math.min(1, Math.max(0, (now - t0) / ms));
      // Départ et arrêt progressifs, vitesse constante entre les deux.
      const r = 0.16;
      const v = 1 / (1 - r);
      const s = u < r ? (v * u * u) / (2 * r) : u > 1 - r ? 1 - (v * (1 - u) * (1 - u)) / (2 * r) : v * (u - r / 2);
      const e = u * u * u * (u * (6 * u - 15) + 10);
      const k = Math.min(1, u / 0.1, (1 - u) / 0.1);
      x = x0 + (toX - x0) * s;
      camera = c0 + (toCamera - c0) * e;
      const late = Math.min(1, Math.max(0, (u - 0.05) / 0.95));
      henX = h0 + (toHen - h0) * (late * late * (3 - 2 * late) * 0.35 + s * 0.65);
      const turn = Math.min(1, 0.55 + u * 9, 0.55 + (1 - u) * 9);
      hero.setAttribute('transform', `translate(${f1(x)} 0) scale(${(dir * turn).toFixed(2)} 1)`);
      shadow.setAttribute('cx', f1(x));
      stride(distance * s, k);
      placeHen(Math.sign(toHen - h0) || 1, Math.abs(henX - h0), k);
      placeCamera();
      if (u < 1) frame = requestAnimationFrame(tick);
      else {
        frame = 0;
        if (thenStand) stand();
      }
    };
    frame = requestAnimationFrame(tick);
  };

  stand();

  return {
    at: () => step,
    stop: halt,
    goTo(n) {
      if (n === step && !frame) return;
      halt();
      const from = step;
      const toX = placeOf(n);
      const toHen = toX - (n === 3 ? 116 : 126);
      const distance = Math.abs(toX - x);
      step = n;
      if (calm.matches || distance < 1) {
        x = toX;
        camera = n * sceneWidth;
        henX = toHen;
        stand();
        return;
      }
      walk(toX, n * sceneWidth, toHen, Math.min(5200, 900 + distance * 2.35), Math.min(from, n) <= 1);
    },
    shift(n) {
      const moving = frame !== 0;
      halt();
      step += n;
      x += n * sceneWidth;
      camera += n * sceneWidth;
      henX += n * sceneWidth;
      if (!moving) stand();
    },
    enter() {
      halt();
      step = 0;
      camera = 0;
      if (calm.matches) {
        x = placeOf(0);
        henX = x - 120;
        stand();
        return;
      }
      x = -170;
      henX = -300;
      show(onTable, () => false);
      walk(placeOf(0), 0, placeOf(0) - 126, 1700, true);
    },
    enterFromRight() {
      halt();
      step = 0;
      camera = 0;
      x = placeOf(0);
      if (calm.matches) {
        stand();
        return;
      }
      x += 330;
      henX = x;
      walk(placeOf(0), 0, placeOf(0), 1500, true);
    },
    leave() {
      halt();
      if (calm.matches) return;
      const edge = camera + sceneWidth * 0.75;
      walk(edge + 190, camera, edge + 60, 1250, step <= 1, false);
    },
  };
}
