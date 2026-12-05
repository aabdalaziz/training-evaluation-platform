// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBook, publicBook, composeBook, BOOK_TOTAL_MIN, type BookData } from '../lib/free/book';
import { FREE_KINDS, makeSlug, isSlug, canApprove } from '../lib/free/content';

const words = (n: number) => Array.from({ length: n }, (_, i) => (i % 5 === 0 ? 'القدرة' : 'المهارة')).join(' ');
const good = () => ({
  title: 'مهارات الحياة الجامعية',
  author: 'د. أحمد محمد عبدالعزيز بداوي',
  publisher: null,
  year: 2026,
  why: words(100),
  points: [words(50), words(50), words(50), words(50), words(50)],
  takeaway: 'ابدأ هذا الأسبوع بتخطيط ساعة واحدة لمذاكرتك.',
  for_whom: 'لطالب السنة التحضيرية الذي يبحث عن طريقة للدراسة.',
  rights: 'ours',
  source: null,
});

test('P86-هـ: النوع book مفعّل، وصيغة الرابط تُقبل', () => {
  assert.ok((FREE_KINDS as readonly string[]).includes('book'));
  const s = makeSlug('book', new Date('2026-12-06T10:00:00Z'), 'Ab-12');
  assert.ok(isSlug(s), s);
  assert.ok(s.startsWith('book-2026-12-06-'));
});

test('ملخص صحيح من حقوقك يُقبل بلا مصدر', () => {
  const r = validateBook(good());
  assert.equal(r.ok, true, r.ok ? '' : JSON.stringify((r as any).errors));
  if (r.ok) { assert.equal(r.value.source, null); assert.ok(r.value.body.length >= 200); }
});

test('عدد الأفكار: أقل من 3 أو أكثر من 5 مرفوض', () => {
  assert.equal(validateBook({ ...good(), points: [words(25), words(25)] }).ok, false);
  assert.equal(validateBook({ ...good(), points: Array.from({ length: 6 }, () => words(25)) }).ok, false);
});

test('كل فكرة بين 20 و60 كلمة', () => {
  assert.equal(validateBook({ ...good(), points: [words(10), words(25), words(25)] }).ok, false);
  assert.equal(validateBook({ ...good(), points: [words(70), words(25), words(25)] }).ok, false);
});

test('الملخص كاملاً ضمن الحد الأدنى والأعلى', () => {
  const short = validateBook({ ...good(), why: words(40), points: [words(20), words(20), words(20)], takeaway: 'خلاصة قصيرة هنا فعلاً.' });
  assert.equal(short.ok, false, 'أقل من ' + BOOK_TOTAL_MIN + ' كلمة');
});

test('حقوق غير «محتوانا» تحتاج مصدراً', () => {
  assert.equal(validateBook({ ...good(), rights: 'summary_with_source', source: null }).ok, false);
  assert.equal(validateBook({ ...good(), rights: 'summary_with_source', source: 'المؤلف، دار النشر، 2020' }).ok, true);
});

test('الاعتماد: الملخص «محتوانا» لا يشترط مصدراً، والكاتب لا يعتمد ملخصه', () => {
  const r = canApprove({ author_id: 'A', status: 'review', rights: 'ours', source_ar: null, kind: 'book' }, 'B', true);
  assert.equal(r.ok, true);
  const self = canApprove({ author_id: 'A', status: 'review', rights: 'ours', source_ar: null, kind: 'book' }, 'A', true);
  assert.equal(self.ok, false);
});

test('العرض العام: غير المنشور لا يظهر، والمنشور بلا معرّفات', () => {
  const r = validateBook(good());
  if (!r.ok) throw new Error('setup');
  const row = { slug: 'book-2026-12-06-ab12', title_ar: r.value.title, book_data: r.value.data as BookData, body_ar: r.value.body, rights: 'ours', source_ar: null, published_at: '2026-12-06T10:00:00Z', status: 'draft' };
  assert.equal(publicBook(row), null);
  const pub = publicBook({ ...row, status: 'published' });
  assert.ok(pub);
  if (pub) {
    assert.equal(pub.points.length, r.value.data.points.length);
    assert.ok(!/author_id|reviewer|\bid\b/.test(Object.keys(pub).join(',')));
  }
});

test('ترحيل 20271212: يوسّع النوع، ويضيف book_data، ويفرض المصدر لغير «محتوانا»، ونسخة .txt مطابقة', () => {
  const sql = readFileSync('supabase/migrations/20271212_portal_p86e_free_book.sql', 'utf8');
  assert.ok(sql.includes("check (kind in ('article','lesson','book'))"));
  assert.ok(sql.includes('add column if not exists book_data jsonb'));
  assert.ok(sql.includes('free_book_source_guard'));
  assert.ok(!/to\s+anon|to\s+authenticated|grant\s+/i.test(sql), 'لا يغيّر الصلاحيات');
  assert.equal(readFileSync('supabase/migrations/20271212_portal_p86e_free_book.sql.txt', 'utf8'), sql);
});
