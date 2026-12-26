import { describe, expect, it } from 'vitest';
import { understand } from './understand';
import { tidyWolof } from './wolof-ear';
import { numbers, plain } from './words';

/** Phrases telles que le modèle wolof les a réellement écrites pendant les essais. */
describe('Oreille wolof', () => {
  it.each([
    ['findal ñaa fokk neen', 'laying', 20],
    ['findal ñaa sukki neen', 'laying', 20],
    ['bindal ñaar fokki neen', 'laying', 20],
    ['dama jaay fokk ak ñaar neen ci awa', 'sale', 12],
    ['juroom neen toj nano', 'eggExit', 5],
    ['dugal teemeya ak juroom benn neen ci ku was bi', 'load', 106],
    ['dugaal teemeya ak juroom benni neen ci ku va se bi', 'load', 106],
    ['jaay naa ñetti ginaar ñaare junni', 'sale', 3],
    ['ñaari ku dee naaño', 'death', 2],
  ])('« %s »', (heard, action, quantity) => {
    const text = tidyWolof(heard);
    expect(understand(text)).toMatchObject({ kind: 'do', action: { id: action } });
    expect(numbers(plain(text).split(' '))[0]?.value).toBe(quantity);
  });

  it.each([['ñaata neen laa am tey'], ['ñaata xaalis laa am ci cesse bi'], ['ñaata xaalis laa am ci kees bi']])('comprend la question « %s »', (heard) => {
    expect(understand(tidyWolof(heard)).kind).toBe('ask');
  });

  it('recolle un nombre coupé et garde les noms propres', () => {
    expect(tidyWolof('fan weer ak juroom')).toBe('fanweer ak juróom');
    expect(tidyWolof('jaay ci awa ndiaye fatou goliath mamadou')).toBe('jaay ci awa ndiaye fatou goliath mamadou');
  });

  it.each([['waw', 'waaw'], ['wawu', 'waaw'], ['déder', 'déedéet']])('reconnaît la réponse « %s »', (heard, meant) => {
    expect(tidyWolof(heard)).toBe(meant);
  });
});
