// اختبارات P86-ب — المساحة الحرة (مقال الأسبوع): التحقق · الانتقالات · منع الاعتماد الذاتي · العرض العام بلا معرّفات · الرابط
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateArticle, canApprove, transition, publicArticle, makeSlug, isSlug, RIGHTS, FREE_STATUSES, BODY_MIN, TITLE_MIN,
  validateTranslation, translateTransition, approveTranslationTransition,
} from '../lib/free/content';

const BODY = 'فقرة أولى من المقال تشرح الفكرة بوضوح، وفقرة ثانية تعرض مثالاً من الميدان، وفقرة ثالثة تختم بسؤال للقارئ يعود به إلى التطبيق. '.repeat(3);
const OK = { title: 'عنوان مقال الأسبوع', body: BODY, rights: 'ours', source: 'فريق أَثَر' };
const A = 'author-1', R = 'reviewer-2';

test('validateArticle: المقال المكتمل يُقبل ويُقصّ الفراغ', () => {
  const r = validateArticle({ ...OK, title: '   ' + OK.title + '  ' });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value.title, OK.title);
});

test('validateArticle: كل نقص يُرفض بخطأ مفهوم', () => {
  const r1 = validateArticle({ ...OK, title: 'ق' });
  assert.equal(r1.ok, false);
  const r2 = validateArticle({ ...OK, body: 'قصير' });
  assert.equal(r2.ok, false);
  const r3 = validateArticle({ ...OK, rights: 'stolen' });
  assert.equal(r3.ok, false);
  const r4 = validateArticle({ ...OK, source: '' });
  assert.equal(r4.ok, false);
  if (!r2.ok) assert.ok(r2.errors.some((e) => e.includes('النص')));
});

test('الحدود الدنيا محسوبة كما في التصميم', () => {
  assert.equal(TITLE_MIN, 5);
  assert.equal(BODY_MIN, 200);
  assert.equal(validateArticle({ ...OK, body: 'ا'.repeat(BODY_MIN) }).ok, true);
  assert.equal(validateArticle({ ...OK, body: 'ا'.repeat(BODY_MIN - 1) }).ok, false);
});

test('حالات الحقوق الأربع فقط', () => {
  assert.deepEqual([...RIGHTS], ['ours', 'permission', 'official_link', 'summary_with_source']);
  assert.deepEqual([...FREE_STATUSES], ['draft', 'review', 'published', 'archived']);
});

test('الكاتب يرسل مسودته للمراجعة فقط', () => {
  const draft = { author_id: A, status: 'draft' as const, rights: 'ours', source_ar: 'فريق أَثَر' };
  assert.deepEqual(transition(draft, 'submit', A, true), { ok: true, to: 'review' });
  assert.equal((transition(draft, 'submit', R, true) as any).ok, false, 'غير الكاتب لا يرسل');
  const sent = { ...draft, status: 'review' as const };
  assert.equal((transition(sent, 'submit', A, true) as any).ok, false, 'لا إرسال مرتين');
});

test('لا اعتماد ذاتي: الكاتب لا يعتمد مقاله أبدًا', () => {
  const review = { author_id: A, status: 'review' as const, rights: 'ours', source_ar: 'فريق أَثَر' };
  const r = canApprove(review, A, true);
  assert.deepEqual(r, { ok: false, error: 'self_approval' });
  assert.equal((transition(review, 'approve', A, true) as any).ok, false);
});

test('الاعتماد يحتاج مراجعًا آخر، وحالة حقوق، ومصدرًا', () => {
  const review = { author_id: A, status: 'review' as const, rights: 'ours', source_ar: 'فريق أَثَر' };
  assert.deepEqual(transition(review, 'approve', R, true), { ok: true, to: 'published' });
  assert.equal((transition({ ...review, rights: null }, 'approve', R, true) as any).error, 'rights_missing');
  assert.equal((transition({ ...review, source_ar: '' }, 'approve', R, true) as any).error, 'source_missing');
  assert.equal((transition({ ...review, status: 'draft' }, 'approve', R, true) as any).error, 'not_in_review');
  assert.equal((transition(review, 'approve', R, false) as any).error, 'forbidden', 'غير الطاقم لا يعتمد');
});

test('الإرجاع إلى المسودة يحتاج سببًا من 10 أحرف', () => {
  const review = { author_id: A, status: 'review' as const, rights: 'ours', source_ar: 'فريق أَثَر' };
  assert.equal((transition(review, 'return', R, true, 'قصير') as any).error, 'return_note_required');
  assert.deepEqual(transition(review, 'return', R, true, 'الفقرة الثالثة تحتاج مصدرًا'), { ok: true, to: 'draft' });
});

test('التعديل للكاتب في المسودة فقط', () => {
  const draft = { author_id: A, status: 'draft' as const, rights: null, source_ar: null };
  assert.equal((transition(draft, 'update', A, true) as any).ok, true);
  assert.equal((transition(draft, 'update', R, true) as any).ok, false);
  assert.equal((transition({ ...draft, status: 'published' }, 'update', A, true) as any).error, 'not_draft');
});

test('الأرشفة للمنشور فقط، والإنشاء للطاقم', () => {
  const pub = { author_id: A, status: 'published' as const, rights: 'ours', source_ar: 'فريق أَثَر' };
  assert.deepEqual(transition(pub, 'archive', R, true), { ok: true, to: 'archived' });
  assert.equal((transition({ ...pub, status: 'draft' }, 'archive', R, true) as any).error, 'not_published');
  assert.deepEqual(transition(null, 'create', A, true), { ok: true, to: 'draft' });
  assert.equal((transition(null, 'create', A, false) as any).error, 'forbidden');
});

test('العرض العام لا يحمل أي معرّف أو بيانات كاتب ومراجع', () => {
  const v = publicArticle({ slug: 'article-2026-12-06-ab12', title_ar: 'عنوان', body_ar: 'فقرة\n\nفقرة ثانية', rights: 'ours', source_ar: 'فريق أَثَر', published_at: '2026-12-06T00:00:00Z', kind: 'article' });
  const json = JSON.stringify(v);
  assert.equal(json.includes(A) || json.includes(R), false);
  assert.deepEqual(Object.keys(v).sort(), ['available_langs', 'body', 'kind', 'published_at', 'rights', 'rights_label', 'served_lang', 'slug', 'source', 'title']);
  assert.deepEqual(v.body, ['فقرة', 'فقرة ثانية']);
  assert.equal(v.rights_label, 'محتوانا');
  assert.equal(v.served_lang, 'ar');
});

const TR_OK = { title: 'Why we measure', body: 'English paragraph one about impact over time. '.repeat(8), source: 'Athar team' };
const pubRow = (extra: Record<string, unknown> = {}) => ({
  slug: 'article-2026-12-06-ab12', kind: 'article', title_ar: 'عنوان', body_ar: 'فقرة عربية\n\nثانية', rights: 'ours', source_ar: 'فريق أَثَر', published_at: '2026-12-06T00:00:00Z',
  ...extra,
});

test('الترجمة غير المعتمدة لا تُعرض للعامّ أبداً، ويبقى العرض بالعربية', () => {
  const row = pubRow({ title_en: TR_OK.title, body_en: TR_OK.body, source_en: TR_OK.source, tr_en_status: 'draft' });
  const v = publicArticle(row, 'en');
  assert.equal(v.served_lang, 'ar');
  assert.equal(v.title, 'عنوان');
  assert.deepEqual(v.available_langs, ['ar']);
});

test('الترجمة المعتمدة تُعرض بلغتها، وتظهر في اللغات المتاحة', () => {
  const row = pubRow({ title_en: TR_OK.title, body_en: TR_OK.body, source_en: TR_OK.source, tr_en_status: 'approved' });
  const v = publicArticle(row, 'en');
  assert.equal(v.served_lang, 'en');
  assert.equal(v.title, TR_OK.title);
  assert.equal(v.rights_label, 'Our content');
  assert.deepEqual(v.available_langs, ['ar', 'en']);
  assert.equal(publicArticle(row, 'fr').served_lang, 'ar', 'الفرنسية غير معتمدة فتبقى العربية');
});

test('لغة غير مدعومة تعود إلى العربية', () => {
  assert.equal(publicArticle(pubRow(), 'de' as any).served_lang, 'ar');
});

test('الترجمة: التحقق من الحقول الثلاثة', () => {
  assert.equal(validateTranslation({ title: 'Ok title', body: TR_OK.body, source: 'Athar' }).ok, true);
  assert.equal(validateTranslation({ title: 'x', body: 'short', source: '' }).ok, false);
});

test('حفظ الترجمة من الطاقم فقط، ويعيدها إلى مسودة', () => {
  assert.deepEqual(translateTransition({ author_id: A, status: 'review' }, R, true), { ok: true, to: 'draft' });
  assert.equal((translateTransition({ author_id: A, status: 'review' }, R, false) as any).error, 'forbidden');
  assert.equal((translateTransition({ author_id: A, status: 'archived' }, R, true) as any).error, 'archived');
});

test('اعتماد الترجمة: مراجع غير الكاتب وغير المُترجم فقط', () => {
  const base = { author_id: A, status: 'review' as const, tr_status: 'draft' as const, translator_id: 'translator-3' };
  assert.deepEqual(approveTranslationTransition(base, 'reviewer-4', true), { ok: true, to: 'approved' });
  assert.equal((approveTranslationTransition(base, A, true) as any).error, 'self_approval', 'الكاتب لا يعتمد');
  assert.equal((approveTranslationTransition(base, 'translator-3', true) as any).error, 'translator_self_approval', 'المُترجم لا يعتمد ترجمته');
  assert.equal((approveTranslationTransition({ ...base, tr_status: 'none' }, 'reviewer-4', true) as any).error, 'not_tr_draft');
  assert.equal((approveTranslationTransition({ ...base, translator_id: null }, 'reviewer-4', true) as any).error, 'no_translator');
  assert.equal((approveTranslationTransition(base, 'reviewer-4', false) as any).error, 'forbidden');
});

test('الرابط: نوع + تاريخ + 4 أحرف، ويُتحقق منه', () => {
  const s = makeSlug('article', new Date('2026-12-06T10:00:00Z'), 'Ab-12');
  assert.equal(s, 'article-2026-12-06-ab12');
  assert.equal(isSlug(s), true);
  assert.equal(isSlug('../etc/passwd'), false);
  assert.equal(isSlug('article-2026-12-06-AB12'), false);
  assert.equal(makeSlug('article', new Date('2026-12-06T10:00:00Z'), '').length, 'article-2026-12-06-'.length + 4);
});
