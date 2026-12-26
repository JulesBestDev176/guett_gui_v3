import { agree } from './arabic-count';
import ar from './ar.json';
import fr from './fr.json';
import { loadServerTexts, serverText } from './server-text';

const flat = (node: object, path = ''): string[] => Object.entries(node).flatMap(([k, v]) => (typeof v === 'string' ? [path + k] : flat(v as object, `${path}${k}.`)));

describe('R-T-13 application en arabe', () => {
  it('garde le texte du serveur en français quand l’écran est en français', async () => {
    await loadServerTexts('fr');
    expect(serverText('Identifiant ou mot de passe incorrect')).toBe('Identifiant ou mot de passe incorrect');
  });

  it('traduit les phrases du serveur avec leurs valeurs, et laisse les noms saisis', async () => {
    await loadServerTexts('ar');
    expect(serverText('Identifiant ou mot de passe incorrect')).toBe('المعرّف أو كلمة المرور غير صحيحة');
    expect(serverText('a ajouté le client Fatou')).toBe('إضافة الزبون Fatou');
    expect(serverText('Aliment introuvable')).toBe('Aliment: غير موجود');
    expect(serverText('a chargé 3 œufs dans C1')).toBe('وضع 3 بيضات في C1');
    expect(serverText('Encaissement · CMD-2026-0041')).toBe('تحصيل · CMD-2026-0041');
    expect(serverText('Fatou Ndiaye')).toBe('Fatou Ndiaye');
  });

  it.each([['1 بيضة', 'بيضة واحدة'], ['2 يوم', 'يومين'], ['7 يومًا', '7 أيام'], ['24 بيضة', '24 بيضة'], ['105 بيضة', '105 بيضات'], ['1 200 بيضة', '1 200 بيضة']])('accorde « %s »', (text, expected) => {
    expect(agree(text)).toBe(expected);
  });

  it('a une traduction pour chaque texte', () => {
    const arabic = new Set(flat(ar));
    expect(flat(fr).filter((k) => !arabic.has(k) && !k.endsWith('_one'))).toEqual([]);
  });
});
