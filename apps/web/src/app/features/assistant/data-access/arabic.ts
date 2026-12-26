/**
 * Arabe dicté ou écrit, ramené aux mots français que l'assistant comprend déjà (« بعت 5 كتاكيت » → « vendu 5 poussins »).
 * Un mot inconnu est gardé : c'est souvent un nom.
 */

/** Sans voyelles brèves, et une seule forme par lettre : l'arabe s'écrit rarement deux fois pareil. */
const bare = (word: string) => word.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');

const UNITS: Record<string, number> = {};
const count = (value: number, words: string) => { for (const w of words.split(' ')) UNITS[bare(w)] = value; };
count(0, 'صفر');
count(1, 'واحد واحدة');
count(2, 'اثنان اثنين اثنتان اثنتين اتنين جوج زوج');
count(3, 'ثلاثة ثلاث تلاتة تلات');
count(4, 'أربعة أربع');
count(5, 'خمسة خمس');
count(6, 'ستة ست');
count(7, 'سبعة سبع');
count(8, 'ثمانية ثمان ثماني تمانية تمن');
count(9, 'تسعة تسع');
count(10, 'عشرة عشر');
count(20, 'عشرون عشرين');
count(30, 'ثلاثون ثلاثين تلاتين');
count(40, 'أربعون أربعين');
count(50, 'خمسون خمسين');
count(60, 'ستون ستين');
count(70, 'سبعون سبعين');
count(80, 'ثمانون ثمانين تمانين');
count(90, 'تسعون تسعين');
count(200, 'مئتان مئتين مائتان مائتين ميتين');
for (const [value, words] of [[300, 'ثلاثمئة ثلاثمائة'], [400, 'أربعمئة أربعمائة'], [500, 'خمسمئة خمسمائة'], [600, 'ستمئة ستمائة'], [700, 'سبعمئة سبعمائة'], [800, 'ثمانمئة ثمانمائة'], [900, 'تسعمئة تسعمائة']] as const) count(value, words);
const HUNDRED = new Set(['مئة', 'مائة', 'مية'].map(bare));
const THOUSAND = new Set(['ألف', 'آلاف', 'ألفا'].map(bare));
const TWO_THOUSAND = new Set(['ألفان', 'ألفين'].map(bare));

/** Mots et groupes de mots, avec leur sens français dans le vocabulaire de l'assistant. */
const WORDS = new Map<string, string>();
const means = (french: string, arabic: string) => { for (const w of arabic.split(',')) WORDS.set(bare(w.trim()), french); };
// Élevage
means('oeufs', 'بيض, بيضة, بيضات');
means('2 oeufs', 'بيضتان, بيضتين');
means('poussins', 'كتكوت, كتاكيت, كتكوتا, صوص, صيصان, فلوس, فلاليس, فرخ, أفراخ, فراخ');
means('2 poussins', 'كتكوتين, كتكوتان');
means('poulets', 'دجاج, طائر, طائرا, طيور');
means('poules', 'دجاجة, دجاجات');
means('2 poules', 'دجاجتين, دجاجتان');
means('coqs', 'ديك, ديوك, ديكا, ديكة, ذكر, ذكور');
means('2 coqs', 'ديكين, ديكان');
means('femelles', 'أنثى, إناث');
means('reproducteurs', 'طيور التربية, للتربية, تربية, أمهات');
means('lot', 'قطيع, قطعان');
means('chargement', 'دفعة, دفعات');
means('couveuse', 'حاضنة, حاضنات, فقاسة, مفرخة');
means('poussiniere', 'حضانة, حضانة الكتاكيت');
means('batiment', 'حظيرة, حظائر, مدجنة');
means('race', 'سلالة, سلالات');
means('croissance', 'تسمين, نمو');
means('isolement', 'عزل');
// Gestes
means('ramasse', 'جمعت, جمعنا, جمع, باضت, باض');
means('ponte', 'وضع البيض, إنتاج البيض, بيض اليوم');
means('note', 'سجل, سجلت, تسجيل, اكتب');
means('ajoute', 'أضف, أضفت, أضفنا, إضافة, زد, زدت');
means('enleve', 'أزل, أزلت, انزع, نزعت, إزالة');
means('sors', 'أخرج, أخرجت, أخرجنا, إخراج, خرج, خروج');
means('mets', 'ضع, وضعت, وضعنا, أدخل, أدخلت, حط, حطيت');
means('retourne', 'قلب, قلبت, قلبنا, تقليب');
means('mirage', 'فحص البيض, فحص, فحصت');
means('eclosion', 'فقس, فقست, فقسوا, ولد, ولدت, ولدوا, ولادة');
means('cloture', 'أنه, أنهيت, إنهاء, أغلق, أغلقت, إغلاق');
means('fini', 'انتهى, انتهت, خلص, نفد');
means('deplace', 'انقل, نقلت, نقلنا, نقل');
means('pese', 'وزنت, وزنا, وزن, الوزن');
means('corrige', 'صحح, صححت, تصحيح');
means('effectif', 'عدد الطيور');
means('separe', 'افصل, فصلت, فصل');
means('garde', 'احتفظ, احتفظت, احتفظنا, احتفاظ');
means('reforme', 'استبعد, استبعدت, استبعاد');
means('soigne', 'عالجت, عالج, عالجنا, علاج');
means('gueri', 'شفي, شفيت, شفوا, تعافى, تعافت');
means('vaccine', 'لقحت, لقحنا, لقح, تلقيح, ملقح, ملقحة');
means('vaccin', 'لقاح, لقاحات');
means('ouvre', 'افتح, فتحت, فتحنا, فتح');
means('montre', 'أرني, اعرض, اذهب إلى, اذهب');
means('change', 'غير, غيرت, تغيير, بدل');
means('nouveau', 'جديد, جديدة');
means('nouveau client', 'زبون جديد, زبونة جديدة, عميل جديد');
means('nouvel article', 'صنف جديد, منتج جديد');
means('nouveau batiment', 'حظيرة جديدة');
means('nouvelle couveuse', 'حاضنة جديدة');
means('annule', 'ألغ, ألغي, ألغيت, إلغاء');
means('regle', 'حلت, عولج, عولجت, تم, تمت');
// États
means('morts', 'ميت, ميتة, ميتين, أموات, مات, ماتت, ماتوا, نفوق, نفق, نفقت');
means('casses', 'مكسور, مكسورة, مكسر, تالف, تالفة');
means('feles', 'مشقوق, مشقوقة');
means('perdus', 'ضائع, ضائعة, ضاع, ضاعت');
means('mange', 'أكلت, أكلنا, أكل, أكلوا');
means('a manger', 'للأكل, للاستهلاك');
means('a couver', 'للتحضين, للتفريخ');
means('fecondes', 'مخصب, مخصبة');
means('donne', 'أعطيت, أعطينا, هدية, أهديت');
means('vieux', 'قديم, قديمة');
means('molle', 'لينة, لين');
means('petits', 'صغير, صغيرة, صغار');
means('sales', 'متسخ, متسخة, وسخ');
means('deformes', 'مشوه, مشوهة');
means('clairs', 'غير مخصب, غير مخصبة, غير المخصب, فارغ, فارغة');
means('douteux', 'مشكوك, مشكوك فيه, مشكوك فيها');
means('pourris', 'فاسد, فاسدة, متعفن');
means('faibles', 'ضعيف, ضعيفة, ضعاف, ضعف');
means('malades', 'مريض, مريضة, مرضى, مرض, مرضت');
means('diarrhee', 'إسهال');
means('abattement', 'خمول, تعب, متعبة');
means('mangent peu', 'لا تأكل, لا يأكل, يأكل قليلا, تأكل قليلا');
means('tousse', 'يسعل, تسعل, سعال');
means('boite', 'يعرج, تعرج, عرج');
means('plumes', 'ريش, ريشها, ريشه');
means('ecrase', 'سحق, مسحوق, دهس');
means('predateur', 'مفترس, حيوان مفترس, قط, كلب, سرق');
means('chaleur', 'حر, حرارة');
// Ventes et argent
means('vendu', 'بعت, بعنا, بيع, باع, مبيع');
means('vente', 'مبيعات, للبيع, أبيع');
means('commande', 'طلب, طلبية, طلبات, حجز, احجز');
means('livre', 'سلم, سلمت, سلمنا, تسليم, توصيل');
means('client', 'زبون, زبونة, زبائن, عميل, عملاء');
means('paye', 'دفع, دفعت, دفعنا, سدد, تسديد');
means('doit', 'دين, ديون, عليه, عليهم, مدين, يدين');
means('avance', 'عربون, تسبيق, مقدم');
means('prix', 'سعر, أسعار, ثمن');
means('achete', 'اشتريت, اشترينا, شراء, اشترى');
means('depense', 'مصروف, مصاريف, مصروفات, صرفت, صرفنا');
means('gagne', 'ربح, ربحت, ربحنا, أرباح, كسبنا');
means('caisse', 'صندوق');
means('solde d ouverture', 'رصيد افتتاحي, الرصيد الافتتاحي');
means('solde', 'رصيد');
means('apport', 'مساهمة, ساهمت, ساهم');
means('argent', 'مال, فلوس الصندوق, نقود');
means('ma poche', 'جيبي, مالي, من جيبي');
means('especes', 'نقدا, كاش, نقد');
means('francs', 'فرنك, فرنكا, فرنكات');
means('euros', 'يورو');
means('aliment', 'علف, أعلاف');
means('vitamines', 'فيتامين, فيتامينات');
means('veterinaire', 'بيطري, طبيب بيطري, بيطار');
means('medicament', 'دواء, أدوية');
means('electricite', 'كهرباء');
means('eau', 'ماء, مياه');
means('transport', 'نقل البضاعة, مواصلات, سيارة أجرة, بنزين, وقود');
means('salaire', 'أجرة, راتب, رواتب, عامل, عمال');
means('materiel', 'معدات, أدوات');
means('litiere', 'فرشة, نشارة');
means('sacs', 'كيس, أكياس, كيسا');
means('2 sacs', 'كيسين, كيسان');
means('kg', 'كيلو, كيلوغرام, كيلوغرامات, كغ');
means('grammes', 'غرام, غراما, غرامات, جرام, غ');
means('litres', 'لتر, لترا, لترات');
means('doses', 'جرعة, جرعات');
means('stock', 'مخزون');
means('article', 'صنف, منتج');
means('automatique', 'آلية, آلي, أوتوماتيك');
means('manuelle', 'يدوية, يدوي');
means('alerte', 'تنبيه, تنبيهات');
means('client renonce', 'تراجع الزبون');
means('autre', 'آخر, أخرى');
means('notice', 'نشرة');
means('protocole', 'بروتوكول');
means('habitude', 'عادة, خبرتي');
// Questions, réponses, jours
means('combien', 'كم, ما عدد');
means('qui', 'مين');
means('quels', 'ما, ماذا, ما هي, ما هو, أي');
means('quand', 'متى');
means('reste', 'بقي, باقي, يبقى, تبقى');
means('disponible', 'متاح, متوفر, متوفرة');
means('places', 'أماكن, مكان');
means('oui', 'نعم, أجل, موافق, أكيد, ايوه');
means('non', 'لا, كلا');
means('stop', 'توقف, قف');
means('zero', 'لا شيء, لا أحد');
means('activite', 'نشاط');
means('taches', 'مهام, عمل اليوم, أعمال');
means('sante', 'صحة');
means('membres', 'شركاء, شريك, أعضاء');
means('parametres', 'إعدادات');
means('bilan', 'حصيلة, تقرير, تقارير');
means('compte', 'حسابي');
means('pour', 'لأجل, من أجل, إلى');
means('aujourd', 'اليوم, هذا اليوم');
means('hier', 'أمس, البارحة');
means('avant hier', 'أول أمس, قبل أمس');
means('apres demain', 'بعد غد, بعد غدا');
means('demain', 'غدا, غد, بكرة');
means('il y a', 'قبل, منذ');
means('dans', 'بعد');
means('jours', 'يوم, أيام, يوما');
means('2 jours', 'يومين, يومان');
means('semaine', 'أسبوع, أسابيع, أسبوعا');
means('2 semaines', 'أسبوعين, أسبوعان');
means('mois', 'شهر, أشهر, شهور');
means('2 mois', 'شهرين, شهران');
means('ce mois', 'هذا الشهر');
means('dimanche', 'الأحد');
means('lundi', 'الاثنين');
means('mardi', 'الثلاثاء');
means('mercredi', 'الأربعاء');
means('jeudi', 'الخميس');
means('vendredi', 'الجمعة');
means('samedi', 'السبت');
for (const [i, names] of ['يناير, جانفي', 'فبراير, فيفري', 'مارس', 'أبريل, أفريل', 'مايو, ماي', 'يونيو, جوان', 'يوليو, جويلية', 'أغسطس, أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'].entries())
  means(['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'][i]!, names);
/** Petits mots sans rôle pour l'assistant. */
means('', 'من, في, على, عن, مع, هل, هذا, هذه, يوم الـ, عندي, عندنا, لي, لنا, قد');

const LONGEST = Math.max(...[...WORDS.keys()].map((k) => k.split(' ').length));

/** Sens d'un mot, avec ses particules collées : « والكتاكيت », « للزبون », « بالصندوق ». */
function meaning(word: string): string | undefined {
  for (const particle of ['', 'و', 'ف', 'ال', 'وال', 'لل', 'بال', 'ب', 'ل', 'وب', 'ول']) {
    if (!word.startsWith(particle) || word.length - particle.length < 2) continue;
    const known = WORDS.get(word.slice(particle.length));
    if (known !== undefined) return known;
  }
  return undefined;
}

export const isArabicWord = (word: string) => /^[\u0621-\u064a]/.test(word);
/** Le mot appartient au vocabulaire : ce n'est donc pas un nom de personne. */
export const isKnownArabic = (word: string) => meaning(bare(word)) !== undefined || bare(word) in UNITS;

/** Nombre écrit en lettres à partir de `from` : « مئة وخمسة وعشرون » → 125. */
function readNumber(words: string[], from: number): { value: number; to: number } | null {
  let total = 0;
  let group = 0;
  let i = from;
  for (; i < words.length; i++) {
    const w = i > from && words[i]!.startsWith('و') && words[i]!.length > 2 ? words[i]!.slice(1) : words[i]!;
    const joined = w !== words[i];
    const digits = /^\d+$/.test(w) && THOUSAND.has(words[i + 1] ?? '') ? Number(w) : undefined;
    const unit = digits ?? UNITS[w];
    if (THOUSAND.has(w)) { total += (group || 1) * 1000; group = 0; }
    else if (TWO_THOUSAND.has(w)) total += 2000;
    else if (HUNDRED.has(w)) group = joined || !group ? group + 100 : group * 100;
    // « خمسة عشر » (15) se dit sans « و » ; ailleurs, deux nombres qui se suivent sont deux nombres.
    else if (unit !== undefined && (i === from || joined || unit === 10 && group > 0 && group < 10 || total > 0 && group === 0)) group += unit;
    else break;
  }
  return i === from ? null : { value: total + group, to: i };
}

/** Phrase arabe en mots français simples ; le reste du texte est rendu tel quel. */
export function fromArabic(text: string): string {
  if (!/[\u0621-\u064a\u0660-\u0669]/.test(text)) return text;
  const latin = text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/(\d)[٬،,](?=\d{3}\b)/g, '$1');
  const words = latin.split(/[^\p{L}\p{M}\p{N}\u0640]+/u).filter(Boolean).map(bare);
  const out: string[] = [];
  for (let i = 0; i < words.length;) {
    const n = readNumber(words, i);
    if (n) {
      // Un « واحد » seul reste un mot : il peut n'être qu'un article.
      out.push(n.value === 1 && n.to === i + 1 ? 'un' : String(n.value));
      i = n.to;
      continue;
    }
    // « من » en tête interroge (« qui ») ; ailleurs, il veut dire « de ».
    if (i === 0 && words[0] === 'من') {
      out.push('qui');
      i++;
      continue;
    }
    let taken = 0;
    for (let size = Math.min(LONGEST, words.length - i); size > 0 && !taken; size--) {
      const said = size === 1 ? meaning(words[i]!) : meaning(words.slice(i, i + size).join(' '));
      if (said === undefined) continue;
      if (said) out.push(said);
      taken = size;
    }
    if (!taken) out.push(words[i]!);
    i += taken || 1;
  }
  return out.join(' ');
}
