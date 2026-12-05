/**
 * P86-ب — «المساحة الحرة» (المرحلة ب): مقال الأسبوع فقط، بمسار مراجعة بشري.
 *  · الحالات: مسودة → بانتظار المراجعة → منشور → مؤرشف (وللعودة من المراجعة إلى المسودة مع سبب)
 *  · لا يعتمد المقال إلا شخص غير كاتبه، وبعد أن تُحدَّد حالة الحقوق ومصدر المحتوى
 *  · العرض العام لا يحمل أي معرّف مستخدم
 *  خالصة (بلا مكتبات خادم) وتُستعمل في الواجهة والـAPI والاختبارات.
 */

export const FREE_KINDS = ['article'] as const;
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
export function canApprove(article: { author_id: string | null; status: FreeStatus; rights: string | null; source_ar?: string | null }, actorId: string, isStaffWriter: boolean): { ok: true } | { ok: false; error: string } {
  if (!isStaffWriter) return { ok: false, error: 'forbidden' };
  if (article.status !== 'review') return { ok: false, error: 'not_in_review' };
  if (!article.author_id) return { ok: false, error: 'no_author' };
  if (article.author_id === actorId) return { ok: false, error: 'self_approval' };
  if (!article.rights || !(RIGHTS as readonly string[]).includes(article.rights)) return { ok: false, error: 'rights_missing' };
  if (!article.source_ar || article.source_ar.trim().length < SOURCE_MIN) return { ok: false, error: 'source_missing' };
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

/** الصيغة العامة: بلا معرّفات ولا بيانات كاتب أو مراجع. */
export function publicArticle(row: { slug: string; title_ar: string; body_ar: string; rights: string; source_ar: string; published_at: string | null; kind: string }) {
  return {
    slug: row.slug,
    kind: row.kind,
    title: row.title_ar,
    body: row.body_ar.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
    rights: row.rights,
    rights_label: RIGHTS_AR[row.rights as Rights] || '',
    source: row.source_ar,
    published_at: row.published_at,
  };
}

/** رابط مقال مفهوم وثابت: نوع + تاريخ + أربعة أحرف عشوائية. */
export function makeSlug(kind: FreeKind, now: Date, rand: string): string {
  const d = now.toISOString().slice(0, 10);
  const r = rand.toLowerCase().replace(/[^a-z0-9]/g, '').padEnd(4, 'x').slice(0, 4);
  return `${kind}-${d}-${r}`;
}

export const isSlug = (s: string) => /^[a-z]+-\d{4}-\d{2}-\d{2}-[a-z0-9]{4}$/.test(s);
