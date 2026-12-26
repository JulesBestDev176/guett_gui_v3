/** Ce que fait l'assistant : le globe change d'ampleur, de vitesse, de forme et de chaleur selon l'état. */
export type GlobeMode = 'rest' | 'listen' | 'think' | 'act' | 'answer';

/** Lu à chaque image. `speaking` fait pulser le globe pendant qu'une voix parle. */
export interface GlobeState {
  mode(): GlobeMode;
  speaking(): boolean;
}

const SIZE = 780;
const CENTER = SIZE / 2;
const RADIUS = 285;
/** Une coque verte, un cœur doré comme un jaune d'œuf, et un halo de poussière. */
const SHELL = 66_000;
const CORE = 16_000;
const POINTS = SHELL + CORE + 8_000;
/** Un appareil lent dessine moins de points, jamais moins que cela. */
const MIN_POINTS = 26_000;
const SLOW_FRAME_MS = 12;
/** Valeurs par point : x, y, z, rayon, hasard. */
const STRIDE = 5;

/** Réglages d'un état : ondulation, rotation, torsion, forme d'œuf, éclat, balayage de lumière, part d'or. */
type Look = [wave: number, spin: number, twist: number, egg: number, glow: number, sweep: number, gold: number];
const LOOKS: Record<GlobeMode, Look> = {
  rest: [0.6, 0.2, 0.35, 0, 0.95, 0, 0.3],
  listen: [0.7, 0.3, 0.4, 0, 1.1, 0, 0.35],
  think: [0.95, 1.7, 1.3, 0, 1, 0, 0.15],
  act: [0.45, 0.6, 0.2, 1, 1.05, 1, 1],
  answer: [0.65, 0.28, 0.4, 0, 1.08, 0, 0.55],
};

/** Sinus précalculé : l'angle est un index entier dans la table, replié par masque. */
const TABLE = 4096;
const MASK = TABLE - 1;
const PER_RADIAN = TABLE / (2 * Math.PI);
const QUARTER = TABLE / 4;

function buildPoints() {
  const values = new Float32Array(POINTS * STRIDE);
  const kinds = new Uint8Array(POINTS);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0, q = 0; n < POINTS; n++, q += STRIDE) {
    const y = 1 - 2 * random();
    const angle = random() * 2 * Math.PI;
    const ring = Math.sqrt(1 - y * y);
    // Les sortes sont mélangées pour qu'un dessin allégé garde les mêmes proportions.
    const draw = random() * POINTS;
    const kind = draw < SHELL ? 0 : draw < SHELL + CORE ? 1 : 2;
    values.set([ring * Math.cos(angle), y, ring * Math.sin(angle), 0, random()], q);
    values[q + 3] = kind === 0 ? 1 - random() * random() * 0.045 : kind === 1 ? 0.4 * random() ** 0.4 : 1.03 + random() * random() * 0.27;
    kinds[n] = kind;
  }
  return { values, kinds };
}

/** Dessine le globe dans `canvas` jusqu'à `stop()`. `glow` est la lueur placée derrière. */
export function startGlobe(canvas: HTMLCanvasElement, glow: HTMLElement, state: GlobeState): { stop(): void } {
  const context = canvas.getContext('2d');
  if (!context) return { stop: () => undefined };
  canvas.width = canvas.height = SIZE;
  const image = context.createImageData(SIZE, SIZE);
  const pixels = new Uint32Array(image.data.buffer);
  const reds = new Uint16Array(SIZE * SIZE);
  const greens = new Uint16Array(SIZE * SIZE);
  const blues = new Uint16Array(SIZE * SIZE);
  const sin = Float32Array.from({ length: TABLE }, (_, k) => Math.sin(k / PER_RADIAN));
  const alpha = Uint8Array.from({ length: 1024 }, (_, k) => Math.min(255, 360 * (1 - Math.exp(-k / 78))));
  const { values, kinds } = buildPoints();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let mode = state.mode();
  const look: Look = [...LOOKS[mode]];
  let time = 3;
  let turned = 0;
  let last = 0;
  let count = POINTS;
  let average = 0;
  let voice = 0;
  let burst = 0;
  let frame = 0;

  /** Ajoute la lumière d'un point ; ceux de devant débordent sur leurs voisins. */
  const plot = (i: number, r: number, g: number, b: number, wide: boolean) => {
    reds[i]! += r; greens[i]! += g; blues[i]! += b;
    if (!wide) return;
    for (const j of [i + 1, i + SIZE]) { reds[j]! += r >> 1; greens[j]! += g >> 1; blues[j]! += b >> 1; }
  };

  const draw = (dt: number) => {
    const next = state.mode();
    const ease = 1 - Math.exp(-dt * 3.6);
    LOOKS[next].forEach((goal, k) => { look[k]! += (goal - look[k]!) * ease; });
    // À chaque changement d'état, les points s'écartent puis se rassemblent.
    if (next !== mode) { mode = next; burst = 1; }
    burst *= Math.exp(-dt * 2.6);
    const [wave, spin, twist, egg, shine, sweep, gold] = look;
    time += dt;
    turned += dt * (spin + burst * 1.2);
    const talking = mode === 'listen' || state.speaking();
    const syllable = talking ? Math.abs(Math.sin(time * 6.1) * Math.sin(time * 2.7 + 1) + 0.3 * Math.sin(time * 11.3)) : 0;
    voice += (syllable - voice) * (1 - Math.exp(-dt * 9));

    const light = shine + voice * 0.35;
    const band = 1.25 - ((time * 0.75) % 1) * 2.5;
    const scale = RADIUS * (0.95 + 0.014 * Math.sin(time * 1.2) + voice * 0.035);
    const heart = 1 + 0.1 * Math.sin(time * 2.1) + voice * 0.75;
    const flowA = time * 0.55 * PER_RADIAN;
    const flowB = time * 0.8 * PER_RADIAN;
    const flowC = time * 0.42 * PER_RADIAN;
    const ripple = time * 9 * PER_RADIAN;
    const shellTurn = turned * PER_RADIAN;
    const coreTurn = -turned * 1.7 * PER_RADIAN;
    const tiltCos = Math.cos(0.32);
    const tiltSin = Math.sin(0.32);
    const swirl = twist * 0.5 * PER_RADIAN;
    const sway = PER_RADIAN * wave * 0.62;
    const at = (angle: number) => sin[angle & MASK]!;

    reds.fill(0); greens.fill(0); blues.fill(0);
    for (let n = 0, q = 0; n < count; n++, q += STRIDE) {
      const x = values[q]!, y0 = values[q + 1]!, z = values[q + 2]!, radius = values[q + 3]!, luck = values[q + 4]!;
      const core = kinds[n] === 1;
      // Un champ lent fait glisser les points les uns vers les autres : ils se rangent en voiles.
      const f1 = at((x * 2.3 + z * 1.7) * PER_RADIAN + flowA);
      const f2 = at((y0 * 3.1 + f1 * 1.3) * PER_RADIAN - flowB);
      const f3 = at((z * 2.9 - x * 1.9 + f2 * 1.1) * PER_RADIAN + flowC);
      const angle = (core ? coreTurn : shellTurn) + swirl * at(y0 * 2.4 * PER_RADIAN + flowB) + sway * f2;
      const s = at(angle), c = at(angle + QUARTER);
      const y = y0 + 0.34 * wave * f3 * (1 - y0 * y0);
      const width = (1 - egg * (0.17 + 0.17 * y)) * Math.sqrt((1 - y * y) / (1.0001 - y0 * y0));
      const px = (x * c + z * s) * width;
      const depth = (z * c - x * s) * width;
      const height = y * (1 + egg * 0.06);
      const py = height * tiltCos - depth * tiltSin;
      const pz = height * tiltSin + depth * tiltCos;
      // Les ondes de la voix partent du centre, face à nous.
      const ring = voice * at(pz * 7 * PER_RADIAN + ripple);
      const r = core
        ? radius * scale * heart * (1 + 0.1 * f2)
        : radius * scale * (1 + 0.026 * wave * (f2 + f3) + 0.035 * ring + burst * (luck * luck * 0.42 - 0.05) + (kinds[n] === 2 ? 0.05 * f3 + voice * 0.1 * luck : 0));
      const near = 1 / (1 - pz * 0.17);
      const sx = (CENTER + px * r * near) | 0;
      const sy = (CENTER - py * r * near) | 0;
      if (sx < 1 || sy < 1 || sx > SIZE - 3 || sy > SIZE - 3) continue;
      const front = (pz + 1) * 0.5;
      const i = sy * SIZE + sx;
      if (core) {
        const power = (36 + 54 * front) * (0.6 + gold * 0.75 + voice * 0.6);
        plot(i, power | 0, (power * 0.76) | 0, (power * 0.34) | 0, false);
        continue;
      }
      const fold = f3 > 0 ? f3 * f3 : 0;
      const swept = sweep * Math.max(0, 1 - Math.abs(y - band) * 4.5);
      const warm = Math.min(1, fold * fold * gold * 1.1 + swept);
      const power = (16 + 215 * front * front * (0.2 + 1.05 * fold + 0.7 * Math.max(0, ring)) + swept * 110 + (luck > 0.985 ? 170 * front : 0)) * light;
      // Du vert d'eau au vert tendre, puis vers l'or dans les plis éclairés.
      const mix = 0.5 + 0.5 * f2;
      const red = 0.2 + 0.45 * mix, green = 0.82 + 0.16 * mix, blue = 0.62 + 0.06 * mix;
      plot(i, (power * (red + (1 - red) * warm)) | 0, (power * (green + (0.82 - green) * warm)) | 0, (power * (blue + (0.42 - blue) * warm)) | 0, front > 0.5);
    }

    for (let i = 0; i < pixels.length; i++) {
      const peak = Math.max(reds[i]!, greens[i]!);
      if (!peak) { pixels[i] = 0; continue; }
      const k = 255 / (peak < 170 ? peak : 170 + (peak - 170) * 0.45);
      pixels[i] = (alpha[Math.min(1023, peak)]! << 24) | (Math.min(255, blues[i]! * k) << 16) | (Math.min(255, greens[i]! * k) << 8) | Math.min(255, reds[i]! * k);
    }
    context.putImageData(image, 0, 0);
    glow.style.opacity = (0.3 + gold * 0.35 + voice * 0.35).toFixed(2);
    glow.style.transform = `scale(${(1 + voice * 0.22).toFixed(3)})`;
  };

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (calm.matches) {
      // Sans animation : une seule image par état.
      if (last && state.mode() === mode) return;
      last = now;
      mode = state.mode();
      LOOKS[mode].forEach((goal, k) => { look[k] = goal; });
      draw(0);
      return;
    }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    const began = performance.now();
    draw(dt);
    average += (performance.now() - began - average) * 0.1;
    if (average > SLOW_FRAME_MS && count > MIN_POINTS) count -= 1500;
  };
  frame = requestAnimationFrame(loop);
  return { stop: () => cancelAnimationFrame(frame) };
}
