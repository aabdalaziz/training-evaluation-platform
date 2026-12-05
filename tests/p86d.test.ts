// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateLesson, publicLesson, wordCount, readMinutes, LESSON_WORDS_MIN, LESSON_WORDS_MAX } from '../lib/free/lesson';
import { FREE_KINDS, makeSlug, isSlug } from '../lib/free/content';

const words = (n: number) => Array.from({ length: n }, (_, i) => (i % 7 === 0 ? 'الانتباه' : 'التدريب')).join(' ');
const good = () => ({
  title: 'هل المحاكيات تنفع؟',
  goal: 'أن تفرّق بين المحاكاة المفيدة والمحاكاة الشكلية.',
  body: words(150),
  practice: 'اختر موقفاً واحداً من عملك وصِفه في ثلاث جمل.',
  rights: 'ours',
  source: null,
});

test('P86-د: النوع lesson مفعّل مع المقال', () => {
  assert.ok((FREE_KINDS as readonly string[]).includes('lesson'));
  assert.ok((FREE_KINDS as readonly string[]).includes('article'));
  const s = makeSlug('lesson', new Date('2026-12-06T10:00:00Z'), 'Ab-12');
  assert.ok(isSlug(s), s);
  assert.ok(s.startsWith('lesson-2026-12-06-'));
});

test('درس صحيح بحقوق «محتوانا» يُقبل بلا مصدر', () => {
  const r = validateLesson(good());
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.value.source, null); assert.equal(r.value.rights, 'ours'); }
});

test('النص أقل من الحد الأدنى من الكلمات مرفوض', () => {
  const r = validateLesson({ ...good(), body: words(LESSON_WORDS_MIN - 1) });
  assert.equal(r.ok, false);
});

test('النص أكثر من الحد الأعلى من الكلمات مرفوض', () => {
  const r = validateLesson({ ...good(), body: words(LESSON_WORDS_MAX + 1) });
  assert.equal(r.ok, false);
});

test('الهدف والخطوة العملية لهما حدود قصيرة', () => {
  assert.equal(validateLesson({ ...good(), goal: 'قصير' }).ok, false);
  assert.equal(validateLesson({ ...good(), practice: 'قصير' }).ok, false);
});

test('حقوق غير «محتوانا» تحتاج مصدراً', () => {
  assert.equal(validateLesson({ ...good(), rights: 'permission', source: null }).ok, false);
  const ok = validateLesson({ ...good(), rights: 'official_link', source: 'موقع رسمي للجهة' });
  assert.equal(ok.ok, true);
});

test('حقوق غير معروفة مرفوضة', () => {
  assert.equal(validateLesson({ ...good(), rights: 'stolen' }).ok, false);
});

test('عدّ الكلمات وزمن القراءة يُحسبان ولا يُدّعيان', () => {
  assert.equal(wordCount('  كلمة   أخرى  '), 2);
  assert.equal(readMinutes(words(10)), 1, 'الحد الأدنى دقيقة واحدة');
  assert.equal(readMinutes(words(260)), 2, '260 كلمة ≈ دقيقتان');
  assert.equal(String(readMinutes(words(260))), '2', 'الأرقام بالإنجليزية');
});

test('العرض العام: غير المنشور لا يظهر، والمنشور بلا معرّفات', () => {
  const row = { slug: 'lesson-2026-12-06-ab12', title_ar: 'عنوان', goal_ar: 'هدف واضح هنا', body_ar: `${words(130)}\n\n${words(130)}`, practice_ar: 'خطوة عملية واضحة', rights: 'ours', source_ar: null, published_at: '2026-12-06T10:00:00Z', status: 'draft' };
  assert.equal(publicLesson(row), null);
  const pub = publicLesson({ ...row, status: 'published' });
  assert.ok(pub);
  if (pub) {
    assert.equal(pub.paragraphs.length, 2, 'الفقرات تُفصل بسطر فارغ');
    const keys = Object.keys(pub).join(',');
    assert.ok(!/author|reviewer|_id|\bid\b/.test(keys), keys);
  }
});

test('ترحيل 20271211: يوسّع النوع، ويضيف الحقول، ويجعل المصدر اختيارياً، ونسخة .txt مطابقة', () => {
  const sql = readFileSync('supabase/migrations/20271211_portal_p86d_free_lesson.sql', 'utf8');
  assert.ok(sql.includes("check (kind in ('article','lesson'))"));
  assert.ok(sql.includes('add column if not exists goal_ar text'));
  assert.ok(sql.includes('add column if not exists practice_ar text'));
  assert.ok(sql.includes('alter column source_ar drop not null'));
  assert.ok(sql.includes('free_lesson_source_guard'));
  assert.ok(!/to\s+anon|to\s+authenticated|grant\s+/i.test(sql), 'لا يغيّر الصلاحيات');
  assert.equal(readFileSync('supabase/migrations/20271211_portal_p86d_free_lesson.sql.txt', 'utf8'), sql);
});
