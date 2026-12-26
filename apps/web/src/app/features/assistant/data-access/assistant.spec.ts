import { bootMockServer } from '../../../core/mock/boot';
import type { MockServer } from '../../../core/mock/server';
import appFr from '../../../core/i18n/fr.json';
import { answer } from './answers';
import { Dialog, type Farm, type Step } from './dialog';
import { PHRASES, plural, type SpokenLang } from './phrases';
import { ACTIONS, understand } from './understand';
import { NO, YES, numbers, plain } from './words';

/** L'assistant est essayé contre le serveur simulé, qui applique les mêmes règles que l'API. */
class Bench {
  readonly server: MockServer;
  readonly farm: Farm;
  private readonly token: string;

  constructor(lang: SpokenLang = 'fr') {
    localStorage.clear();
    this.server = bootMockServer(() => new Date('2026-12-26T10:00:00Z'));
    const admin = this.server.db.memberships.find((m) => m.role === 'ADMIN')!;
    const user = this.server.db.users.find((u) => u.id === admin.userId)!;
    this.token = this.server.openSession(user.id);
    this.farm = {
      today: this.server.today(),
      me: { id: user.id, name: user.fullName },
      currency: { code: 'XOF', minorUnits: 0 },
      firstVaccine: 'Newcastle',
      get: async <T>(path: string, params: Record<string, string | number | boolean> = {}) => this.call('GET', path, undefined, params) as T,
      say: (key, params = {}) => {
        const phrase = (PHRASES[lang] as Record<string, string>)[key];
        if (!phrase) throw new Error(`Phrase absente : ${lang} ${key}`);
        return plural(phrase.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k])), params, lang);
      },
      label: (group, code) => (appFr as unknown as Record<string, Record<string, string>>)[group]![code]!,
      money: (m) => `${m} F`,
      number: String,
      day: String,
    };
  }

  call(method: string, path: string, body?: unknown, params: Record<string, string | number | boolean> = {}): unknown {
    const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    const r = this.server.handle({ method, path, query, body: structuredClone(body), headers: { authorization: `Bearer ${this.token}`, 'idempotency-key': crypto.randomUUID() } });
    if (r.status >= 400) throw new Error(`${path} : ${JSON.stringify(r.body)}`);
    return structuredClone(r.body);
  }

  /** Dit une phrase puis répond aux questions, par une phrase ou en touchant le premier choix (`*`). */
  async talk(...said: string[]): Promise<{ step: Step; asked: string[]; dialog: Dialog }> {
    const intent = understand(said[0]!);
    if (intent.kind !== 'do') throw new Error(`Pas une action : ${said[0]} → ${JSON.stringify(intent)}`);
    const dialog = new Dialog(intent.action, this.farm);
    const asked: string[] = [];
    let step = await dialog.hear(said[0]!);
    for (const reply of said.slice(1)) {
      if (step.kind !== 'ask') break;
      asked.push(step.question);
      step = reply === '*' ? await dialog.choose(step.choices[0]!.value) : await dialog.hear(reply);
    }
    return { step, asked, dialog };
  }

  /** Va au bout de la saisie en touchant le premier choix ou en répondant 1, puis l'enregistre. */
  async run(text: string) {
    const { step: first, dialog } = await this.talk(text);
    let step = first;
    for (let i = 0; step.kind === 'ask' && i < 12; i++) step = step.choices.length ? await dialog.choose(step.choices[0]!.value) : await dialog.hear('1');
    if (step.kind !== 'confirm') throw new Error(`${text} : ${JSON.stringify(step)}`);
    this.call('POST', step.ready.path, step.ready.body);
    return step.ready;
  }
}

const did = (text: string) => { const i = understand(text); return i.kind === 'do' ? i.action.id : i.kind === 'ask' ? `?${i.topic}` : i.kind === 'open' ? i.route : '-'; };

describe('assistant : reconnaître la demande', () => {
  it.each([
    ['24 œufs pour Rainbow', 'laying'], ['J’ai ramassé 30 œufs ce matin', 'laying'], ['Note la ponte', 'laying'],
    ['On a mangé 6 œufs', 'eggExit'], ['Sortir 4 œufs cassés', 'eggExit'], ['Donne 3 œufs', 'eggExit'],
    ['Mets 20 œufs dans la couveuse', 'load'], ['J’ai retourné les œufs', 'turning'], ['Mirage du chargement 3, 2 clairs et 1 mort', 'candling'],
    ['Retire 2 œufs pourris de la couveuse', 'removal'], ['12 poussins sont nés', 'hatch'], ['Clôture le chargement 2', 'closeBatch'], ['Sors 10 poussins de la couveuse', 'transfer'],
    ['3 poussins sont morts', 'death'], ['Déplace le lot 2', 'move'], ['J’ai pesé 5 poulets, 4 kilos', 'weigh'], ['Corrige l’effectif du lot 1', 'adjust'], ['Sépare le lot 1', 'split'],
    ['Les poussins sont malades', 'sick'], ['J’ai soigné le lot 1', 'treat'], ['Le lot est guéri', 'healed'], ['J’ai vacciné les poussins', 'vaccinated'],
    ['Commande de 10 poussins pour Awa', 'order'], ['J’ai vendu 5 poussins à 1500 francs', 'sale'], ['Awa a payé 5000 francs', 'payment'], ['J’ai livré la commande de Awa', 'deliver'], ['Annule la commande 12', 'cancelOrder'],
    ['Nouveau client Moussa Diop', 'newCustomer'], ['Change le prix des œufs à manger', 'setPrice'],
    ['J’ai acheté 2 sacs d’aliment à 30 000 francs', 'expense'], ['Dépense de 2000 francs de transport', 'expense'], ['J’ai payé l’électricité 15 000 francs', 'expense'], ['J’ajoute 10 000 francs dans la caisse', 'contribution'],
    ['Ouvre un sac d’aliment', 'stockOpen'], ['Le sac d’aliment est fini', 'stockEnd'], ['Ajoute 3 sacs d’aliment', 'stockIn'],
    ['Acheté 10 poules reproductrices', 'breedersIn'], ['Réforme 2 poules', 'breedersOut'], ['L’alerte est réglée', 'alertDone'],
  ])('« %s » → %s', (text, id) => expect(did(text)).toBe(id));

  it.each([
    ['ñaar fukk ak ñeent nen', 'laying'], ['Bindal fukki nen Rainbow', 'laying'], ['Lekk nañu juróom nen', 'eggExit'], ['ñetti cuuj dee nañu', 'death'], ['Dugal ñaar fukki nen ci couveuse bi', 'load'],
    ['Jaay naa fukki cuuj', 'sale'], ['Awa fey na juróomi junni', 'payment'], ['Cuuj yi dañu feebar', 'sick'], ['Jënd naa ñaari saaku dundu', 'expense'], ['Walbati naa nen yi', 'turning'],
    ['Yóbbu naa komànd Awa', 'deliver'], ['Saaku dundu bi jeex na', 'stockEnd'],
  ])('wolof : « %s » → %s', (text, id) => expect(did(text)).toBe(id));

  it.each([
    ['Combien d’œufs en stock ?', '?eggs'], ['Combien d’œufs hier ?', '?laid'], ['Il reste combien de places dans les couveuses', '?places'], ['Combien de poussins', '?birds'], ['Qui me doit de l’argent', '?owed'],
    ['Combien dans la caisse', '?cash'], ['Qu’est-ce que je dois faire aujourd’hui', '?tasks'], ['Quand sont les prochaines éclosions', '?hatches'], ['Combien de morts', '?dead'], ['Quel est le prix des poussins', '?price'],
    ['Combien j’ai dépensé ce mois', '?month'], ['Qu’est-ce que je peux vendre', '?sellable'], ['Il reste combien de sacs d’aliment', '?stock'],
    ['Ñaata nen ñoo am ci stock bi', '?eggs'], ['Ñaata nen lañu for démb', '?laid'], ['Ñaata cuuj laa am', '?birds'], ['Ñaata xaalis moo nekk ci kees gi', '?cash'], ['Kan moo ma ameel bor', '?owed'],
    ['Montre les bilans', '/bilans'], ['Quel temps fait-il', '-'],
  ])('« %s » → %s', (text, id) => expect(did(text)).toBe(id));
});

describe('assistant : arabe', () => {
  it.each([
    ['24 بيضة لسلالة Rainbow', 'laying'], ['جمعنا ٣٠ بيضة هذا الصباح', 'laying'], ['سجل البيض', 'laying'], ['أكلنا 6 بيضات', 'eggExit'], ['ضع عشرين بيضة في الحاضنة', 'load'], ['قلبت البيض', 'turning'],
    ['فحص البيض للدفعة 3', 'candling'], ['فقس 12 كتكوتا', 'hatch'], ['أخرج 10 كتاكيت من الحاضنة', 'transfer'], ['ماتت ثلاثة كتاكيت', 'death'], ['نقلت القطيع 2', 'move'], ['وزنت 5 دجاجات، 4 كيلو', 'weigh'],
    ['الكتاكيت مريضة', 'sick'], ['عالجت القطيع 1', 'treat'], ['شفي القطيع', 'healed'], ['لقحت الكتاكيت', 'vaccinated'], ['طلب 10 كتاكيت لأجل Awa', 'order'], ['بعت 5 كتاكيت بـ 1500 فرنك', 'sale'],
    ['دفعت Awa 5000 فرنك', 'payment'], ['سلمت طلب Awa', 'deliver'], ['إلغاء الطلب 12', 'cancelOrder'], ['زبون جديد محمد', 'newCustomer'], ['غير سعر البيض', 'setPrice'],
    ['اشتريت كيسين من العلف بـ 30000 فرنك', 'expense'], ['مصروف 2000 فرنك مواصلات', 'expense'], ['أضفت 10000 فرنك إلى الصندوق', 'contribution'], ['انتهى كيس العلف', 'stockEnd'], ['أضف 3 أكياس علف', 'stockIn'],
    ['كم بيضة في المخزون؟', '?eggs'], ['كم بيضة أمس؟', '?laid'], ['من عليه دين؟', '?owed'], ['كم في الصندوق؟', '?cash'], ['كم كتكوتا؟', '?birds'], ['كم سعر الكتاكيت؟', '?price'], ['كم الأموات؟', '?dead'],
    ['متى الفقس القادم؟', '?hatches'], ['كم مكانا في الحاضنات؟', '?places'], ['أرني التقارير', '/bilans'],
  ])('« %s » → %s', (text, id) => expect(did(text)).toBe(id));

  it('lit le groupe, le nombre, les cassés et le jour dans une seule phrase', async () => {
    const b = new Bench('ar');
    const breed = b.server.db.breeds.find((x) => b.server.db.breederPools.some((p) => p.breedId === x.id))!;
    const { step, asked } = await b.talk(`جمعت أمس خمسة وعشرين بيضة، منها 2 مكسورة، ${breed.name}`);
    expect(asked).toEqual([]);
    expect(step).toMatchObject({ kind: 'confirm', ready: { path: '/egg-collections', body: { date: '2026-12-25', collected: 25, damaged: 2 } } });
  });

  it('crée la commande d’un nouveau client nommé en arabe', async () => {
    const { step } = await new Bench('ar').talk('طلب بيضتين للأكل للزبون محمد فال غدا', '*', '*', '*');
    expect(step).toMatchObject({ kind: 'confirm', ready: { path: '/orders', body: { newCustomer: { name: 'محمد فال' }, wantedOn: '2026-12-27', lines: [{ product: 'TABLE_EGG', quantity: 2 }] } } });
  });

  it('comprend oui et non', () => {
    expect(YES.test(plain('نعم'))).toBe(true);
    expect(NO.test(plain('لا'))).toBe(true);
    expect(NO.test(plain('إلغاء'))).toBe(true);
  });

  it.each([['خمسة عشر', 15], ['مئة وخمسة وعشرون', 125], ['ثلاثمئة وخمسون', 350], ['ألفان وخمسمئة', 2500], ['خمسة آلاف', 5000], ['١٢٬٥٠٠', 12500], ['15 ألف', 15000]])('« %s » = %i', (text, value) => {
    expect(numbers(plain(text).split(' ')).map((n) => n.value)).toEqual([value]);
  });
});

describe('assistant : remplir une saisie', () => {
  it('lit le groupe, le nombre, les cassés et le jour dans une seule phrase', async () => {
    const b = new Bench();
    const breed = b.server.db.breeds.find((x) => b.server.db.breederPools.some((p) => p.breedId === x.id))!;
    const { step, asked } = await b.talk(`24 œufs dont 2 cassés hier pour ${breed.name}`);
    expect(asked).toEqual([]);
    expect(step).toMatchObject({ kind: 'confirm', ready: { path: '/egg-collections', body: { date: '2026-12-25', collected: 24, damaged: 2 } } });
  });

  it('demande seulement ce qui manque, puis accepte une correction', async () => {
    const b = new Bench();
    const breed = b.server.db.breeds.find((x) => b.server.db.breederPools.some((p) => p.breedId === x.id))!;
    const { step, asked, dialog } = await b.talk(`Note la ponte de ${breed.name}`, 'vingt-deux');
    expect(asked).toEqual(['Combien d’œufs ?']);
    expect(step).toMatchObject({ kind: 'confirm', ready: { body: { collected: 22 } } });
    expect(await dialog.amend('non, 23')).toMatchObject({ kind: 'confirm', ready: { body: { collected: 23 } } });
    expect(await dialog.amend('merci')).toBeNull();
  });

  it('refuse de sortir plus d’œufs que le stock', async () => {
    const { step } = await new Bench().talk('On a mangé 9000 œufs', '*');
    expect(step.kind).toBe('stop');
  });

  it('compte les dërëm en 5 francs', async () => {
    const { step } = await new Bench().talk('Dépense transport ñaari téeméer dërëm');
    expect(step).toMatchObject({ kind: 'confirm', ready: { body: { amountMinor: 1000, category: 'TRANSPORT' } } });
  });

  it('crée la commande d’un nouveau client nommé dans la phrase', async () => {
    const b = new Bench();
    const { step } = await b.talk('Commande de 2 œufs à manger pour Zeynab demain', '*', '*', '*');
    expect(step).toMatchObject({ kind: 'confirm', ready: { path: '/orders', body: { newCustomer: { name: 'Zeynab' }, wantedOn: '2026-12-27', lines: [{ product: 'TABLE_EGG', quantity: 2 }] } } });
  });

  it.each([
    '24 œufs pour ponte', 'On a mangé 1 œufs', 'Mets 2 œufs dans la couveuse', 'Retire 1 œuf cassé de la couveuse', 'Il y a 2 poussins morts', 'Déplace le lot', 'J’ai pesé 2 poulets, 3 kilos', 'Corrige l’effectif du lot',
    'Sépare le lot', 'Les poussins toussent', 'Commande de 2 œufs', 'J’ai vendu 2 œufs', 'Un client a payé 100 francs', 'J’ai livré une commande', 'Annule la commande', 'Nouveau client Zeynab Sow', 'Change le prix des œufs à 200 francs',
    'Dépense de 2000 francs de transport', 'J’ai acheté 2 sacs d’aliment à 30000 francs', 'Le solde d’ouverture est de 5000 francs', 'Ajoute 3 sacs d’aliment', 'Acheté des poules reproductrices', 'Réforme 1 poule', 'Nouveau batiment', 'Nouvelle couveuse', 'Nouvel article',
  ])('enregistre vraiment « %s »', async (text) => {
    await expect(new Bench().run(text)).resolves.toMatchObject({ path: expect.any(String) });
  });

  it('ajoute un apport une fois la caisse ouverte', async () => {
    const b = new Bench();
    expect((await b.talk('J’ajoute 1000 francs dans la caisse')).step.kind).toBe('stop');
    await b.run('Le solde d’ouverture est de 5000 francs');
    await expect(b.run('J’ajoute 1000 francs dans la caisse')).resolves.toMatchObject({ body: { amountMinor: 1000 } });
  });

  it('répond à toutes les questions dans les trois langues', async () => {
    for (const lang of ['fr', 'wo', 'ar'] as const) {
      const b = new Bench(lang);
      for (const q of ['Qui me doit', 'Combien dans la caisse', 'Quel prix pour les poussins', 'Qu’est-ce que je peux vendre', 'Combien de commandes', 'Combien d’argent ce mois', 'Combien de places', 'Quand la prochaine éclosion', 'Combien d’œufs hier', 'Combien d’œufs', 'Combien de vaccins', 'Combien de malades', 'Combien de morts', 'Combien de reproducteurs', 'Combien de poussins', 'Combien de sacs', 'Qui a fait quoi', 'Quoi faire', 'Combien d’œufs cette semaine']) {
        const i = understand(q);
        expect(i.kind, q).toBe('ask');
        if (i.kind === 'ask') expect((await answer(i.topic, q, b.farm)).value, q).toBeTruthy();
      }
    }
  });

  it('a les mêmes phrases en français, en wolof et en arabe', () => {
    expect(Object.keys(PHRASES.ar).sort()).toEqual(Object.keys(PHRASES.fr).sort());
    expect(Object.keys(PHRASES.wo).sort()).toEqual(Object.keys(PHRASES.fr).sort());
    const phrases = new Set(Object.keys(PHRASES.fr));
    for (const a of ACTIONS) for (const f of a.fields) {
      expect(phrases.has(f.ask), f.ask).toBe(true);
      if (f.kind === 'choice') expect(phrases.has(f.none), f.none).toBe(true);
    }
  });
});
