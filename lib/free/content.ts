/**
 * P86-ب — «المساحة الحرة» (المرحلة ب): مقال الأسبوع فقط، بمسار مراجعة بشري.
 *  · الحالات: مسودة → بانتظار المراجعة → منشور → مؤرشف (وللعودة من المراجعة إلى المسودة مع سبب)
 *  · لا يعتمد المقال إلا شخص غير كاتبه، وبعد أن تُحدَّد حالة الحقوق ومصدر المحتوى
 *  · العرض العام لا يحمل أي معرّف مستخدم
 *  خالصة (بلا مكتبات خادم) وتُستعمل في الواجهة والـAPI والاختبارات.
 */

export const FREE_KINDS = ['article', 'lesson', 'book'] as const;
export type FreeKind = typeof FREE_KINDS[number];

export const FREE_STATUSES = ['draft', 'review', 'published', 'archived'] as const;
export type FreeStatus = typeof FREE_STATUSES[number];
export const STATUS_AR: Record<FreeStatus, string> = { draft: 'مسودة', review: 'بانتظار المراجعة', published: 'منشور', archived: 'مؤرشف' };

/** حالة الحقوق: كل محتوى له واحدة منها (من التصميم القسم 1.2) */
export const RIGHTS = ['ours', 'permission', 'official_link', 'summary_with_source'] as const;
export type Rights = typeof RIGHTS[number];
export const RIGHTS_AR: Record<Rights, string> = {
  ours: 'محتوانا',
  permission: 'بإذن مكتوب',
  official_link: 'رابط رسمي',
  summary_with_source: 'ملخص بإشارة إلى المصدر',
};

export const TITLE_MIN = 5, TITLE_MAX = 120;
export const BODY_MIN = 200, BODY_MAX = 8000;
export const SOURCE_MIN = 3, SOURCE_MAX = 200;
export const RETURN_MIN = 10, RETURN_MAX = 300;

export type ArticleInput = { title: unknown; body: unknown; rights: unknown; source: unknown };
export type Clean = { title: string; body: string; rights: Rights; source: string };

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');

/** تحقّق من محتوى المقال قبل الحفظ أو الإرسال للمراجعة. يُعيد الأخطاء بالعربية. */
export function validateArticle(input: ArticleInput): { ok: true; value: Clean } | { ok: false; errors: string[] } {
  const title = str(input.title), body = str(input.body), source = str(input.source);
  const rights = input.rights as Rights;
  const errors: string[] = [];
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) errors.push(`العنوان بين ${TITLE_MIN} و${TITLE_MAX} حرفًا`);
  if (body.length < BODY_MIN || body.length > BODY_MAX) errors.push(`النص بين ${BODY_MIN} و${BODY_MAX} حرفًا`);
  if (!(RIGHTS as readonly string[]).includes(rights)) errors.push('حدّد حالة الحقوق');
  if (source.length < SOURCE_MIN || source.length > SOURCE_MAX) errors.push(`المصدر أو الإشارة بين ${SOURCE_MIN} و${SOURCE_MAX} حرفًا`);
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { title, body, rights, source } };
}

/** المقال منشور يحتاج اعتمادًا بشريًا مكتملًا: حقوق معروفة، ومصدر، ومراجع غير الكاتب. */
export function canApprove(article: { author_id: string | null; status: FreeStatus; rights: string | null; source_ar?: string | null; kind?: string }, actorId: string, isStaffWriter: boolean): { ok: true } | { ok: false; error: string } {
  if (!isStaffWriter) return { ok: false, error: 'forbidden' };
  if (article.status !== 'review') return { ok: false, error: 'not_in_review' };
  if (!article.author_id) return { ok: false, error: 'no_author' };
  if (article.author_id === actorId) return { ok: false, error: 'self_approval' };
  if (!article.rights || !(RIGHTS as readonly string[]).includes(article.rights)) return { ok: false, error: 'rights_missing' };
  /* P86-د: درس «محتوانا» لا يحتاج مصدراً (المصدر إلزامي لغير «محتوانا») */
  const ownLesson = (article.kind === 'lesson' || article.kind === 'book') && article.rights === 'ours';
  if (!ownLesson && (!article.source_ar || article.source_ar.trim().length < SOURCE_MIN)) return { ok: false, error: 'source_missing' };
  return { ok: true };
}

export type Action = 'create' | 'update' | 'submit' | 'return' | 'approve' | 'archive';

/** انتقالات الحالة: مَن يفعل ماذا ومن أي حالة. */
export function transition(
  article: { author_id: string | null; status: FreeStatus; rights: string | null; source_ar?: string | null } | null,
  action: Action,
  actorId: string,
  isStaffWriter: boolean,
  note?: string,
): { ok: true; to: FreeStatus } | { ok: false; error: string } {
  if (action === 'create') return isStaffWriter ? { ok: true, to: 'draft' } : { ok: false, error: 'forbidden' };
  if (!article) return { ok: false, error: 'not_found' };
  const isAuthor = article.author_id === actorId;
  switch (action) {
    case 'update':
      if (!isAuthor) return { ok: false, error: 'forbidden' };
      if (article.status !== 'draft') return { ok: false, error: 'not_draft' };
      return { ok: true, to: 'draft' };
    case 'submit':
      if (!isAuthor || !isStaffWriter) return { ok: false, error: 'forbidden' };
      if (article.status !== 'draft') return { ok: false, error: 'not_draft' };
      return { ok: true, to: 'review' };
    case 'return': {
      if (!isStaffWriter) return { ok: false, error: 'forbidden' };
      if (article.status !== 'review') return { ok: false, error: 'not_in_review' };
      const n = String(note || '').trim();
      if (n.length < RETURN_MIN || n.length > RETURN_MAX) return { ok: false, error: 'return_note_required' };
      return { ok: true, to: 'draft' };
    }
    case 'approve': {
      const c = canApprove(article, actorId, isStaffWriter);
      return c.ok ? { ok: true, to: 'published' } : c;
    }
    case 'archive':
      if (!isStaffWriter) return { ok: false, error: 'forbidden' };
      if (article.status !== 'published') return { ok: false, error: 'not_published' };
      return { ok: true, to: 'archived' };
  }
}

/** اللغات المعروضة للعامّ: العربية الأصل، والإنجليزية والفرنسية بعد اعتمادهما. */
export const TR_LANGS = ['en', 'fr'] as const;
export type TrLang = typeof TR_LANGS[number];
export type PublicLang = 'ar' | TrLang;
export const isTrLang = (x: unknown): x is TrLang => (TR_LANGS as readonly unknown[]).includes(x);
export const RIGHTS_LABEL: Record<PublicLang, Record<Rights, string>> = {
  ar: { ours: 'محتوانا', permission: 'بإذن مكتوب', official_link: 'رابط رسمي', summary_with_source: 'ملخص بإشارة إلى المصدر' },
  en: { ours: 'Our content', permission: 'With written permission', official_link: 'Official link', summary_with_source: 'Summary with source credit' },
  fr: { ours: 'Notre contenu', permission: 'Avec autorisation écrite', official_link: 'Lien officiel', summary_with_source: 'Résumé avec source citée' },
};

/** حقول الترجمة كما تُخزَّن في الجدول، لكل لغة. */
export type TrRow = {
  title_en?: string | null; body_en?: string | null; source_en?: string | null; tr_en_status?: TrStatus | null; tr_en_translator_id?: string | null; tr_en_reviewer_id?: string | null;
  title_fr?: string | null; body_fr?: string | null; source_fr?: string | null; tr_fr_status?: TrStatus | null; tr_fr_translator_id?: string | null; tr_fr_reviewer_id?: string | null;
};
export type TrStatus = 'none' | 'draft' | 'approved';
export const trFields = (lang: TrLang) => ({
  title: `title_${lang}` as const, body: `body_${lang}` as const, source: `source_${lang}` as const,
  status: `tr_${lang}_status` as const, translator: `tr_${lang}_translator_id` as const, reviewer: `tr_${lang}_reviewer_id` as const,
});

/** تحقّق من ترجمة لغة واحدة (العنوان والنص والمصدر). */
export function validateTranslation(input: { title: unknown; body: unknown; source: unknown }): { ok: true; value: { title: string; body: string; source: string } } | { ok: false; errors: string[] } {
  const title = str(input.title), body = str(input.body), source = str(input.source);
  const errors: string[] = [];
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) errors.push(`العنوان بين ${TITLE_MIN} و${TITLE_MAX} حرفًا`);
  if (body.length < BODY_MIN || body.length > BODY_MAX) errors.push(`النص بين ${BODY_MIN} و${BODY_MAX} حرفًا`);
  if (source.length < SOURCE_MIN || source.length > SOURCE_MAX) errors.push(`المصدر بين ${SOURCE_MIN} و${SOURCE_MAX} حرفًا`);
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { title, body, source } };
}

/** حفظ ترجمة: من الطاقم، ويعيدها إلى «مسودة» بمُترجم جديد ودون مراجع. */
export function translateTransition(
  article: { author_id: string | null; status: FreeStatus } | null,
  actorId: string, isStaffWriter: boolean,
): { ok: true; to: TrStatus } | { ok: false; error: string } {
  if (!isStaffWriter) return { ok: false, error: 'forbidden' };
  if (!article) return { ok: false, error: 'not_found' };
  if (article.status === 'archived') return { ok: false, error: 'archived' };
  return { ok: true, to: 'draft' };
}

/** اعتماد ترجمة: مراجع غير الكاتب وغير المُترجم، ولا تكون إلا مسودة. */
export function approveTranslationTransition(
  article: { author_id: string | null; status: FreeStatus; tr_status: TrStatus; translator_id: string | null } | null,
  actorId: string, isStaffWriter: boolean,
): { ok: true; to: TrStatus } | { ok: false; error: string } {
  if (!isStaffWriter) return { ok: false, error: 'forbidden' };
  if (!article) return { ok: false, error: 'not_found' };
  if (article.tr_status !== 'draft') return { ok: false, error: 'not_tr_draft' };
  if (!article.translator_id) return { ok: false, error: 'no_translator' };
  if (article.author_id === actorId) return { ok: false, error: 'self_approval' };
  if (article.translator_id === actorId) return { ok: false, error: 'translator_self_approval' };
  return { ok: true, to: 'approved' };
}

/** الصيغة العامة: بلا معرّفات ولا بيانات كاتب أو مراجع. تعرض لغة الطلب إن كانت معتمدة، وإلا العربية. */
export function publicArticle(row: { slug: string; kind: string; title_ar: string; body_ar: string; rights: string; source_ar: string; published_at: string | null } & TrRow, lang: PublicLang = 'ar') {
  const langs = (['en', 'fr'] as const).filter((l) => (row as any)[`tr_${l}_status`] === 'approved' && (row as any)[`title_${l}`]);
  const served: PublicLang = lang !== 'ar' && langs.includes(lang) ? lang : 'ar';
  const pick = (k: 'title' | 'body' | 'source') => served === 'ar'
    ? (k === 'title' ? row.title_ar : k === 'body' ? row.body_ar : row.source_ar)
    : (row as any)[`${k}_${served}`] as string;
  const body = String(pick('body')).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return {
    slug: row.slug,
    kind: row.kind,
    title: pick('title'),
    body,
    rights: row.rights,
    rights_label: RIGHTS_LABEL[served][row.rights as Rights] || '',
    source: pick('source'),
    published_at: row.published_at,
    served_lang: served,
    available_langs: ['ar', ...langs] as PublicLang[],
  };
}

/** رابط مقال مفهوم وثابت: نوع + تاريخ + أربعة أحرف عشوائية. */
export function makeSlug(kind: FreeKind, now: Date, rand: string): string {
  const d = now.toISOString().slice(0, 10);
  const r = rand.toLowerCase().replace(/[^a-z0-9]/g, '').padEnd(4, 'x').slice(0, 4);
  return `${kind}-${d}-${r}`;
}

export const isSlug = (s: string) => /^[a-z]+-\d{4}-\d{2}-\d{2}-[a-z0-9]{4}$/.test(s);
