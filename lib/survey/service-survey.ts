// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * P86-أ — «استبانة نهاية الخدمة»: خالصة (بلا مكتبات خادم) وتُستعمل في الواجهة والـAPI والاختبارات.
 *  · سبعة أسئلة عامة لكل خدمات أَثَر، بست لغات: العربية · English · Français · اردو · Bahasa Indonesia · Türkçe
 *  · الحدّ k = 5 لمتوسط الرضا، و30 لنسبة التوصية (لا يُعرض أقل من ذلك للعامّة أبدًا)
 *  · الاستبانة المستقلة للتدريب لا تدخل هنا.
 */
import { RATING_SERVICES } from '../portal/ratings';

export const SURVEY_LANGS = ['ar', 'en', 'fr', 'ur', 'id', 'tr'] as const;
export type SurveyLang = typeof SURVEY_LANGS[number];
export const RTL_LANGS: SurveyLang[] = ['ar', 'ur'];
export const LANG_LABEL: Record<SurveyLang, string> = { ar: 'العربية', en: 'English', fr: 'Français', ur: 'اردو', id: 'Bahasa Indonesia', tr: 'Türkçe' };
export const SURVEY_SERVICES = RATING_SERVICES;
export type SurveyService = typeof SURVEY_SERVICES[number];
export const SURVEY_TTL_DAYS = 30;
export const K_SHOW = 5;      // أدنى عدد لعرض متوسط الرضا للعامّة
export const REC_K = 30;      // أدنى عدد لعرض نسبة التوصية للعامّة

export function cleanLang(x: unknown, fallback: SurveyLang = 'ar'): SurveyLang {
  const s = String(x || '').toLowerCase().split('-')[0] as SurveyLang;
  return (SURVEY_LANGS as readonly string[]).includes(s) ? s : fallback;
}
export const isRtl = (l: SurveyLang) => RTL_LANGS.includes(l);

export const SERVICE_NAME: Record<SurveyService, Record<SurveyLang, string>> = {
  miaar: { ar: 'مِعيار', en: 'Miaar', fr: 'Miaar', ur: 'مِعیار', id: 'Miaar', tr: 'Miaar' },
  iqra: { ar: 'اقْرَأْ', en: 'Iqra', fr: 'Iqra', ur: 'اقْرَأْ', id: 'Iqra', tr: 'Iqra' },
  program: { ar: 'البرنامج', en: 'Program', fr: 'Programme', ur: 'پروگرام', id: 'Program', tr: 'Program' },
  diploma: { ar: 'الدبلوم', en: 'Diploma', fr: 'Diplôme', ur: 'ڈپلومہ', id: 'Diploma', tr: 'Diploma' },
  payment: { ar: 'الدفع', en: 'Payment', fr: 'Paiement', ur: 'ادائیگی', id: 'Pembayaran', tr: 'Ödeme' },
  consulting: { ar: 'الاستشارة', en: 'Consulting', fr: 'Conseil', ur: 'مشاورت', id: 'Konsultasi', tr: 'Danışmanlık' },
  portal: { ar: 'بوّابة أَثَر', en: 'Athar portal', fr: 'Portail Athar', ur: 'أثر پورٹل', id: 'Portal Athar', tr: 'Athar portalı' },
};

type L = Record<SurveyLang, string>;
export type QKey = 'q1' | 'q2' | 'q3' | 'q4' | 'q5' | 'q6' | 'q7';
export type Choice = { v: string; label: L };
export type Question = { key: QKey; kind: 'scale5' | 'choice' | 'scale10' | 'choice_note'; text: L; low?: L; high?: L; options?: Choice[] };

const SCALE_LOW: L = { ar: 'ضعيف', en: 'Poor', fr: 'Faible', ur: 'کمزور', id: 'Buruk', tr: 'Zayıf' };
const SCALE_HIGH: L = { ar: 'ممتاز', en: 'Excellent', fr: 'Excellent', ur: 'بہترین', id: 'Sangat baik', tr: 'Mükemmel' };

export const SURVEY_QUESTIONS: Question[] = [
  { key: 'q1', kind: 'scale5', low: SCALE_LOW, high: SCALE_HIGH,
    text: { ar: 'ما مدى رضاك عن الخدمة بشكل عام؟', en: 'How satisfied are you with the service overall?', fr: "Dans l'ensemble, à quel point êtes-vous satisfait(e) du service ?", ur: 'مجموعی طور پر آپ اس خدمت سے کتنے مطمئن ہیں؟', id: 'Secara keseluruhan, seberapa puas Anda dengan layanan ini?', tr: 'Hizmetten genel olarak ne kadar memnunsunuz?' } },
  { key: 'q2', kind: 'choice',
    text: { ar: 'هل حققت الخدمة الهدف الذي جئت من أجله؟', en: 'Did the service achieve the goal you came for?', fr: "Le service a-t-il atteint l'objectif pour lequel vous êtes venu(e) ?", ur: 'کیا اس خدمت نے وہ مقصد پورا کیا جس کے لیے آپ آئے تھے؟', id: 'Apakah layanan ini mencapai tujuan yang Anda inginkan?', tr: 'Hizmet, sizi buraya getiren hedefe ulaştırdı mı?' },
    options: [
      { v: 'yes', label: { ar: 'نعم', en: 'Yes', fr: 'Oui', ur: 'ہاں', id: 'Ya', tr: 'Evet' } },
      { v: 'partly', label: { ar: 'إلى حد ما', en: 'Partly', fr: 'En partie', ur: 'کسی حد تک', id: 'Sebagian', tr: 'Kısmen' } },
      { v: 'no', label: { ar: 'لا', en: 'No', fr: 'Non', ur: 'نہیں', id: 'Tidak', tr: 'Hayır' } },
    ] },
  { key: 'q3', kind: 'scale5', low: SCALE_LOW, high: SCALE_HIGH,
    text: { ar: 'كيف تقيّم التنظيم والتواصل معنا قبل الخدمة وأثناءها؟', en: 'How would you rate our organisation and communication before and during the service?', fr: 'Comment évaluez-vous notre organisation et notre communication avant et pendant le service ?', ur: 'خدمت سے پہلے اور دوران ہماری تنظیم اور رابطے کو آپ کیسے دیکھتے ہیں؟', id: 'Bagaimana Anda menilai pengorganisasian dan komunikasi kami sebelum dan selama layanan?', tr: 'Hizmetten önce ve hizmet sırasındaki organizasyonumuzu ve iletişimimizi nasıl değerlendirirsiniz?' } },
  { key: 'q4', kind: 'scale5', low: SCALE_LOW, high: SCALE_HIGH,
    text: { ar: 'كيف تقيّم سهولة الوصول إلى الخدمة واستخدام المنصة؟', en: 'How easy was it to reach the service and use the platform?', fr: "Dans quelle mesure l'accès au service et l'utilisation de la plateforme ont-ils été faciles ?", ur: 'خدمت تک رسائی اور پلیٹ فارم استعمال کرنا کتنا آسان تھا؟', id: 'Seberapa mudah Anda mengakses layanan dan menggunakan platform?', tr: 'Hizmete erişmek ve platformu kullanmak ne kadar kolaydı?' } },
  { key: 'q5', kind: 'scale5', low: SCALE_LOW, high: SCALE_HIGH,
    text: { ar: 'كيف تقيّم القيمة مقابل الوقت والجهد الذي بذلته؟', en: 'How would you rate the value of the service against the time and effort you invested?', fr: 'Comment évaluez-vous la valeur du service au regard du temps et des efforts investis ?', ur: 'آپ کے صرف کیے گئے وقت اور محنت کے مقابلے میں خدمت کی قدر کیسی ہے؟', id: 'Bagaimana Anda menilai nilai layanan dibandingkan waktu dan usaha yang Anda curahkan?', tr: 'Harcadığınız zaman ve emeğe kıyasla hizmetin değerini nasıl değerlendirirsiniz?' } },
  { key: 'q6', kind: 'scale10',
    low: { ar: 'لن أوصي', en: 'Not likely', fr: 'Pas du tout', ur: 'بالکل نہیں', id: 'Tidak mungkin', tr: 'Hiç ihtimal yok' },
    high: { ar: 'بكل تأكيد', en: 'Very likely', fr: 'Tout à fait', ur: 'ضرور', id: 'Sangat mungkin', tr: 'Kesinlikle' },
    text: { ar: 'ما احتمال أن توصي بأثر لغيرك؟', en: 'How likely are you to recommend Athar to others?', fr: 'Quelle est la probabilité que vous recommandiez Athar à d’autres ?', ur: 'آپ کتنا امکان رکھتے ہیں کہ دوسروں کو أثر کی سفارش کریں؟', id: 'Seberapa mungkin Anda merekomendasikan Athar kepada orang lain?', tr: 'Athar’ı başkalarına tavsiye etme ihtimaliniz nedir?' } },
  { key: 'q7', kind: 'choice_note',
    text: { ar: 'ما الذي نطوّره أولاً؟', en: 'What should we improve first?', fr: 'Que devrions-nous améliorer en premier ?', ur: 'ہمیں سب سے پہلے کیا بہتر کرنا چاہیے؟', id: 'Apa yang sebaiknya kami perbaiki lebih dulu?', tr: 'Önce neyi geliştirmeliyiz?' },
    options: [
      { v: 'content', label: { ar: 'المحتوى والمادة', en: 'Content', fr: 'Contenu', ur: 'مواد اور مشمولات', id: 'Materi dan isi', tr: 'İçerik' } },
      { v: 'organization', label: { ar: 'التنظيم والمواعيد', en: 'Organisation and schedule', fr: 'Organisation et horaires', ur: 'تنظیم اور اوقات', id: 'Pengorganisasian dan jadwal', tr: 'Organizasyon ve zamanlama' } },
      { v: 'communication', label: { ar: 'التواصل والمتابعة', en: 'Communication and follow-up', fr: 'Communication et suivi', ur: 'رابطہ اور فالو اپ', id: 'Komunikasi dan tindak lanjut', tr: 'İletişim ve takip' } },
      { v: 'platform', label: { ar: 'المنصة والتقنية', en: 'Platform and technology', fr: 'Plateforme et technique', ur: 'پلیٹ فارم اور تکنیک', id: 'Platform dan teknologi', tr: 'Platform ve teknoloji' } },
      { v: 'value', label: { ar: 'السعر والقيمة', en: 'Price and value', fr: 'Prix et valeur', ur: 'قیمت اور قدر', id: 'Harga dan nilai', tr: 'Fiyat ve değer' } },
      { v: 'other', label: { ar: 'أخرى', en: 'Other', fr: 'Autre', ur: 'دیگر', id: 'Lainnya', tr: 'Diğer' } },
    ] },
];

export const UI: Record<SurveyLang, Record<string, string>> = {
  ar: { title: 'استبانة نهاية الخدمة', intro: 'رأيك يساعدنا على تحسين الخدمة. سبعة أسئلة قصيرة.', anon: 'إجابتك مرتبطة بحسابك داخليًا، والتقارير تُعرض بالمجاميع فقط.', note: 'ملاحظة (اختيارية)', submit: 'إرسال', skip: 'تخطّي', thanks: 'شكرًا — إجابتك تُحسّن أَثَر.', invalid: 'الرابط غير صالح.', expired: 'انتهت صلاحية هذا الرابط.', answered: 'سبق أن أرسلت إجابتك. شكرًا لك.', incomplete: 'أجب عن كل الأسئلة قبل الإرسال.', error: 'تعذّر الإرسال، حاول لاحقًا.', service: 'الخدمة' , skipped: 'تم التخطي — لم يُسجَّل شيء.' },
  en: { title: 'End-of-service survey', intro: 'Your view helps us improve the service. Seven short questions.', anon: 'Your answer is linked to your account internally; reports show totals only.', note: 'Note (optional)', submit: 'Send', skip: 'Skip', thanks: 'Thank you — your answer helps Athar improve.', invalid: 'This link is not valid.', expired: 'This link has expired.', answered: 'You have already sent your answer. Thank you.', incomplete: 'Please answer every question before sending.', error: 'Sending failed. Please try again later.', service: 'Service' , skipped: 'Skipped — nothing was recorded.' },
  fr: { title: 'Questionnaire de fin de service', intro: 'Votre avis nous aide à améliorer le service. Sept questions courtes.', anon: 'Votre réponse est liée à votre compte en interne ; les rapports ne montrent que des totaux.', note: 'Remarque (facultatif)', submit: 'Envoyer', skip: 'Passer', thanks: 'Merci — votre réponse aide Athar à progresser.', invalid: "Ce lien n'est pas valide.", expired: 'Ce lien a expiré.', answered: 'Vous avez déjà envoyé votre réponse. Merci.', incomplete: 'Veuillez répondre à toutes les questions avant d’envoyer.', error: "L'envoi a échoué. Réessayez plus tard.", service: 'Service' , skipped: 'Ignoré — rien n’a été enregistré.' },
  ur: { title: 'خدمت کے اختتام کا سروے', intro: 'آپ کی رائے ہمیں خدمت بہتر بنانے میں مدد دیتی ہے۔ سات مختصر سوالات۔', anon: 'آپ کا جواب داخلی طور پر آپ کے اکاؤنٹ سے منسلک ہے؛ رپورٹس میں صرف مجموعی اعداد دکھائے جاتے ہیں۔', note: 'نوٹ (اختیاری)', submit: 'جمع کریں', skip: 'چھوڑیں', thanks: 'شکریہ — آپ کا جواب أثر کو بہتر بنانے میں مدد دیتا ہے۔', invalid: 'یہ لنک درست نہیں ہے۔', expired: 'اس لنک کی مدت ختم ہو چکی ہے۔', answered: 'آپ اپنا جواب پہلے ہی بھیج چکے ہیں۔ شکریہ۔', incomplete: 'جمع کرنے سے پہلے تمام سوالات کے جواب دیں۔', error: 'جمع کرنے میں ناکامی ہوئی، بعد میں دوبارہ کوشش کریں۔', service: 'خدمت' , skipped: 'چھوڑ دیا گیا — کچھ محفوظ نہیں ہوا۔' },
  id: { title: 'Survei akhir layanan', intro: 'Pendapat Anda membantu kami meningkatkan layanan. Tujuh pertanyaan singkat.', anon: 'Jawaban Anda terhubung dengan akun Anda secara internal; laporan hanya menampilkan total.', note: 'Catatan (opsional)', submit: 'Kirim', skip: 'Lewati', thanks: 'Terima kasih — jawaban Anda membantu Athar berkembang.', invalid: 'Tautan ini tidak valid.', expired: 'Tautan ini sudah kedaluwarsa.', answered: 'Anda sudah mengirim jawaban. Terima kasih.', incomplete: 'Harap jawab semua pertanyaan sebelum mengirim.', error: 'Pengiriman gagal. Coba lagi nanti.', service: 'Layanan' , skipped: 'Dilewati — tidak ada yang disimpan.' },
  tr: { title: 'Hizmet sonu anketi', intro: 'Görüşünüz hizmeti geliştirmemize yardımcı olur. Yedi kısa soru.', anon: 'Yanıtınız iç kullanım için hesabınıza bağlıdır; raporlarda yalnızca toplamlar gösterilir.', note: 'Not (isteğe bağlı)', submit: 'Gönder', skip: 'Atla', thanks: 'Teşekkürler — yanıtınız Athar’ın gelişmesine yardımcı olur.', invalid: 'Bu bağlantı geçerli değil.', expired: 'Bu bağlantının süresi doldu.', answered: 'Yanıtınızı zaten gönderdiniz. Teşekkürler.', incomplete: 'Göndermeden önce tüm soruları yanıtlayın.', error: 'Gönderilemedi, lütfen daha sonra tekrar deneyin.', service: 'Hizmet' , skipped: 'Atlandı — hiçbir şey kaydedilmedi.' },
};

export type Answers = { q1: number; q2: 'yes' | 'partly' | 'no'; q3: number; q4: number; q5: number; q6: number; q7: string; q7_note: string | null };

/** تحقق من الإجابات القادمة من الواجهة. يُعيد القيم النظيفة أو رمز الخطأ. */
export function validateAnswers(input: unknown): { ok: true; value: Answers } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'missing_answers' };
  const a = input as Record<string, unknown>;
  const scale = (v: unknown): number | null => {
    const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  };
  const q1 = scale(a.q1), q3 = scale(a.q3), q4 = scale(a.q4), q5 = scale(a.q5);
  const q6n = Number(a.q6);
  const q6 = Number.isInteger(q6n) && q6n >= 0 && q6n <= 10 ? q6n : null;
  const q2 = a.q2 === 'yes' || a.q2 === 'partly' || a.q2 === 'no' ? a.q2 : null;
  const q7 = typeof a.q7 === 'string' && (SURVEY_QUESTIONS[6].options || []).some((o) => o.v === a.q7) ? a.q7 : null;
  if (q1 === null) return { ok: false, error: 'bad_q1' };
  if (q2 === null) return { ok: false, error: 'bad_q2' };
  if (q3 === null) return { ok: false, error: 'bad_q3' };
  if (q4 === null) return { ok: false, error: 'bad_q4' };
  if (q5 === null) return { ok: false, error: 'bad_q5' };
  if (q6 === null) return { ok: false, error: 'bad_q6' };
  if (q7 === null) return { ok: false, error: 'bad_q7' };
  const note = typeof a.q7_note === 'string' ? a.q7_note.trim().slice(0, 300) : '';
  return { ok: true, value: { q1, q2, q3, q4, q5, q6, q7, q7_note: note || null } };
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 100) / 100 : null);

/** المجاميع: متوسط لكل سؤال رقمي، وعدد التوصيات (المُجيبون 9–10 من 0–10)، وتوزيع السؤالين 2 و7. */
export function summarize(rows: Partial<Answers>[]) {
  const n = rows.length;
  const nums = (k: 'q1' | 'q3' | 'q4' | 'q5' | 'q6') => rows.map((r) => Number(r[k])).filter((x) => Number.isFinite(x));
  const q6 = nums('q6');
  const promoters = q6.filter((x) => x >= 9).length;
  const q2: Record<'yes' | 'partly' | 'no', number> = { yes: 0, partly: 0, no: 0 };
  const q7: Record<string, number> = {};
  for (const r of rows) {
    if (r.q2 === 'yes' || r.q2 === 'partly' || r.q2 === 'no') q2[r.q2]++;
    if (r.q7) q7[r.q7] = (q7[r.q7] || 0) + 1;
  }
  return {
    n,
    avg: { q1: avg(nums('q1')), q3: avg(nums('q3')), q4: avg(nums('q4')), q5: avg(nums('q5')), q6: avg(q6) },
    rec_n: q6.length,
    promoters,
    rec_share: q6.length ? Math.round((promoters / q6.length) * 100) : null,
    q2,
    q7,
  };
}

/** ما يُعرض للعامّة: متوسط الرضا بعد K_SHOW، ونسبة التوصية بعد REC_K. لا شيء أقل من ذلك. */
export function publicView(s: ReturnType<typeof summarize>) {
  return {
    n: s.n >= K_SHOW ? s.n : null,
    avg_q1: s.n >= K_SHOW ? s.avg.q1 : null,
    rec_share: s.rec_n >= REC_K ? s.rec_share : null,
    below_quorum: s.n < K_SHOW,
    k: K_SHOW,
    rec_k: REC_K,
  };
}

/** ما يراه الطاقم: الكل، مع علامة «دون الحد» لكل متوسط لا يكفيه العدد. */
export function staffView(s: ReturnType<typeof summarize>) {
  const low = s.n < K_SHOW;
  return { ...s, below_quorum: low, rec_below_quorum: s.rec_n < REC_K, avg_flags: { q1: low, q3: low, q4: low, q5: low, q6: s.rec_n < K_SHOW } };
}

export const isExpired = (expiresAt: string, now = Date.now()) => new Date(expiresAt).getTime() <= now;

export function inviteExpiry(days: unknown, now = Date.now()): string {
  const d = Math.round(Number(days));
  const dd = Number.isFinite(d) && d >= 1 && d <= 90 ? d : SURVEY_TTL_DAYS;
  return new Date(now + dd * 86400000).toISOString();
}
