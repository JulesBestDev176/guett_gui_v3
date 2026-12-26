import type { MarketLanguage } from '@guettgui/domain';

/**
 * Messages d'erreur du site d'annonces en arabe (R-PA-13), rangés sous leur texte français ; `{n}` tient la place d'un nombre.
 * Un message du module `market` sans traduction fait échouer les tests.
 */
const ARABIC: Record<string, string> = {
  'Accès retiré': 'تم سحب صلاحية الدخول',
  'Action non autorisée pour votre rôle': 'هذا الإجراء غير مسموح لك',
  'Annonce introuvable': 'الإعلان غير موجود',
  'Catégorie introuvable': 'الفئة غير موجودة',
  'Ce numéro n’a pas été prouvé par un code : appelez la personne avant de publier': 'لم يُؤكَّد هذا الرقم برمز: اتصل بالشخص قبل النشر',
  'Ce numéro ne peut plus publier : écrivez-nous depuis la page Aide': 'لم يعد بإمكان هذا الرقم النشر: راسلنا من صفحة المساعدة',
  'Ce paiement a déjà été traité ou remplacé': 'تمت معالجة هذه الدفعة أو استبدالها من قبل',
  'Cette annonce a déjà changé d’état': 'تغيّرت حالة هذا الإعلان من قبل',
  'Cette annonce a été retirée par Daaral Bi : écrivez-nous': 'أزال دارال بي هذا الإعلان: راسلنا',
  'Cette annonce n’est plus en ligne': 'لم يعد هذا الإعلان منشورًا',
  'Cette catégorie existe déjà': 'هذه الفئة موجودة من قبل',
  'Cette clé a déjà servi pour une autre requête': 'استُعمل هذا الطلب من قبل: أعد تحميل الصفحة',
  'Cette durée n’est plus proposée': 'لم تعد هذه المدة متاحة',
  'Cette image ne s’ouvre pas : essayez en JPEG ou PNG': 'تعذّر فتح هذه الصورة: جرّب صيغة JPEG أو PNG',
  'Cette photo contient un virus : nous ne l’avons pas gardée': 'تحتوي هذه الصورة على فيروس: لم نحتفظ بها',
  'Cette saisie est en cours ou son résultat reste à vérifier': 'طلبك قيد المعالجة: تحقّق من النتيجة بعد قليل',
  'Choisissez une catégorie': 'اختر فئة',
  'Code incorrect ou expiré': 'الرمز غير صحيح أو انتهت صلاحيته',
  'Demandez un code WhatsApp pour gérer vos annonces': 'اطلب رمز واتساب لإدارة إعلاناتك',
  'Donnez un nom à la catégorie': 'أدخل اسمًا للفئة',
  'Données invalides': 'البيانات غير صالحة',
  'En-tête Idempotency-Key manquant': 'الطلب غير مكتمل: أعد تحميل الصفحة',
  'En-tête Idempotency-Key manquant ou invalide': 'الطلب غير مكتمل: أعد تحميل الصفحة',
  'Erreur inattendue': 'حدث خطأ غير متوقع',
  'Filtre invalide': 'التصفية غير صالحة',
  'Identifiant ou mot de passe incorrect': 'المعرّف أو كلمة المرور غير صحيحة',
  'La photo n’a pas pu être vérifiée : réessayez dans un instant': 'تعذّر فحص الصورة: أعد المحاولة بعد قليل',
  'La photo ne s’affiche pas pour le moment : réessayez': 'تعذّر عرض الصورة حاليًا: أعد المحاولة',
  'Le lien a expiré ou a déjà été utilisé': 'انتهت صلاحية الرابط أو استُعمل من قبل',
  'Le prix a changé : vérifiez le montant avant d’envoyer': 'تغيّر السعر: تحقّق من المبلغ قبل الإرسال',
  'Les catégories ont changé : rechargez la page': 'تغيّرت الفئات: أعد تحميل الصفحة',
  'Message introuvable': 'الرسالة غير موجودة',
  'Numéro bloqué introuvable': 'الرقم المحظور غير موجود',
  'Numéro de téléphone invalide': 'رقم الهاتف غير صالح',
  'Page invalide': 'الصفحة غير صالحة',
  'Paiement introuvable': 'الدفعة غير موجودة',
  'Photo introuvable': 'الصورة غير موجودة',
  'Quelqu’un a modifié cette fiche entre-temps': 'عدّل شخص آخر هذه الصفحة في هذه الأثناء: أعد تحميلها',
  'Quelqu’un vient de changer ces réglages : rechargez la page': 'غيّر شخص آخر هذه الإعدادات للتو: أعد تحميل الصفحة',
  'Redonnez votre numéro pour continuer': 'أدخل رقمك من جديد للمتابعة',
  'Remettez d’abord l’annonce en ligne': 'أعد نشر الإعلان أولًا',
  'Requête trop volumineuse': 'الملف كبير جدًا',
  'Ressource inconnue': 'الصفحة غير موجودة',
  'Session expirée': 'انتهت الجلسة: سجّل الدخول من جديد',
  'Signalement introuvable': 'البلاغ غير موجود',
  'Trop de codes demandés : réessayez dans une heure': 'طلبت رموزًا كثيرة: أعد المحاولة بعد ساعة',
  'Trop de photos envoyées aujourd’hui : réessayez demain': 'أرسلت صورًا كثيرة اليوم: أعد المحاولة غدًا',
  'Trop de requêtes, réessayez dans un instant': 'طلبات كثيرة: أعد المحاولة بعد قليل',
  'Trop d’essais : réessayez dans quelques minutes': 'محاولات كثيرة: أعد المحاولة بعد بضع دقائق',
  'Un code vient de partir : attendez une minute avant d’en demander un autre': 'أُرسل إليك رمز للتو: انتظر دقيقة قبل طلب رمز آخر',
  'Une photo est introuvable : ajoutez-la de nouveau': 'إحدى الصور غير موجودة: أضفها من جديد',
  'Votre annonce est déjà prolongée : revenez plus tard': 'إعلانك ممدَّد من قبل: عُد لاحقًا',
  'Vous avez déjà {n} annonces en attente de paiement : réglez-les ou retirez-les d’abord': 'إعلاناتك التي تنتظر الدفع وصلت إلى الحد ({n}): ادفع ثمنها أو اسحبها أولًا',
  'Vous avez déjà {n} annonces gratuites en ligne : retirez-en une d’abord': 'إعلاناتك المجانية وصلت إلى الحد ({n}): اسحب واحدًا منها أولًا',
  'WhatsApp ne répond pas pour le moment : réessayez dans quelques minutes': 'واتساب لا يستجيب حاليًا: أعد المحاولة بعد بضع دقائق',
  '{n} photos au maximum': 'الحد الأقصى للصور: {n}',
};

/** Le message dans la langue demandée ; sans traduction, le français reste lisible. */
export function problemText(french: string, language: MarketLanguage): string {
  if (language === 'fr') return french;
  const numbers = french.match(/\d+/g) ?? [];
  const found = ARABIC[french] ?? ARABIC[french.replace(/\d+/g, '{n}')];
  return found ? found.replace(/\{n\}/g, () => numbers.shift() ?? '') : french;
}
