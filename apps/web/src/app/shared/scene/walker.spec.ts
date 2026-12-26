import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWalker } from './walker';

/** Décor minimal : seulement les repères que le marcheur manipule. */
function decor(): SVGSVGElement {
  const poses = [0, 1, 2, 3].map(() => '<g data-pose=""></g>').join('');
  const limbs = ['jpo', 'jp', 'jlo', 'jl', 'bpo', 'bp', 'blo', 'bl', 'q1', 'q2'].map((k) => `<path data-l="${k}"></path>`).join('');
  document.body.innerHTML = `<svg><g data-nuages=""></g><g data-loin=""></g><g data-monde=""><ellipse data-ombre=""></ellipse><g data-poule=""><g data-pc=""></g></g>
    <g data-hero="">${poses}<g data-cote="">${limbs}<g data-t=""></g><g data-b="p"></g><g data-b="l"></g><g data-m="p"></g><g data-m="l"></g><g data-panier=""></g></g></g></g></svg>`;
  return document.querySelector('svg') as unknown as SVGSVGElement;
}
const visiblePose = (svg: SVGSVGElement) => [...svg.querySelectorAll<SVGElement>('[data-pose]')].findIndex((g) => g.style.display !== 'none');

describe('createWalker', () => {
  let frames: FrameRequestCallback[];
  let reduced: boolean;
  beforeEach(() => {
    frames = [];
    reduced = false;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => { frames = []; });
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('marche jusqu’à l’étape demandée puis prend la pose de cette étape', () => {
    const svg = decor();
    const walker = createWalker(svg, 1000, [250, 250, 250, 250]);
    expect(visiblePose(svg)).toBe(0);

    walker.goTo(2);
    expect(visiblePose(svg)).toBe(-1);
    frames.pop()?.(performance.now() + 60_000);

    expect(visiblePose(svg)).toBe(2);
    expect(svg.querySelector('[data-hero]')?.getAttribute('transform')).toBe('translate(2250.0 0)');
  });

  it('va droit à l’étape sans animation quand la personne a demandé moins de mouvement', () => {
    reduced = true;
    const svg = decor();
    createWalker(svg, 1000, [250, 250, 250, 250]).goTo(1);
    expect(frames).toHaveLength(0);
    expect(visiblePose(svg)).toBe(1);
  });

  it('se recale d’un tour de monde sans changer de pose', () => {
    const svg = decor();
    const walker = createWalker(svg, 1000, [945, 925, 945, 940, 945]);
    walker.goTo(4);
    frames.pop()?.(performance.now() + 60_000);
    walker.shift(-4);
    expect(walker.at()).toBe(0);
    expect(visiblePose(svg)).toBe(0);
  });
});
