import { firstNumber, understand } from './understand';

const groups = [{ id: 'a', name: 'Rainbow' }, { id: 'b', name: 'Géante bleue' }];

describe('assistant : comprendre une phrase', () => {
  it.each([
    ['24 œufs', 24], ['vingt-quatre œufs', 24], ['trente et un', 31], ['dix-huit œufs', 18], ['soixante', 60], ['ajoute un œuf', null],
  ])('lit le nombre de « %s »', (text, expected) => expect(firstNumber(text)).toBe(expected));

  it('note une ponte dans le groupe nommé, accents ou non', () => {
    expect(understand('Note 24 œufs pour Rainbow', groups)).toEqual({ kind: 'laying', count: 24, group: groups[0] });
    expect(understand('18 oeufs ramassés chez les geante bleue', groups)).toEqual({ kind: 'laying', count: 18, group: groups[1] });
  });

  it('ne devine pas le groupe quand il y en a plusieurs', () => {
    expect(understand('note 12 œufs', groups)).toEqual({ kind: 'laying', count: 12, group: null });
    expect(understand('note 12 œufs', groups.slice(0, 1))).toEqual({ kind: 'laying', count: 12, group: groups[0] });
  });

  it.each([
    ['Combien d’œufs en stock ?', 'eggs'], ['Il reste combien de places dans les couveuses', 'places'], ['Combien de poussins', 'chicks'],
    ['Qui me doit de l’argent', 'toCollect'], ['Combien dans la caisse', 'cash'], ['Qu’est-ce que je dois faire aujourd’hui', 'tasks'],
  ])('répond à « %s »', (text, topic) => expect(understand(text, groups)).toEqual({ kind: 'ask', topic }));

  it.each([
    ['Nouvelle commande', '/ventes/commandes/nouvelle'], ['Une commande de 30 œufs', '/ventes/commandes/nouvelle'], ['Deux poules sont mortes', '/lots/deces'], ['Ajoute une dépense', '/argent/depense'],
  ])('ouvre le bon formulaire pour « %s »', (text, route) => expect(understand(text, groups)).toMatchObject({ kind: 'open', route }));

  it('reconnaît oui, non et l’incompris', () => {
    expect(understand('Oui, enregistre', groups).kind).toBe('yes');
    expect(understand('Non', groups).kind).toBe('no');
    expect(understand('Quel temps fait-il', groups).kind).toBe('unknown');
  });
});
