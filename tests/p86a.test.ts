// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
// اختبارات P86-أ — استبانة نهاية الخدمة: الأسئلة السبعة · اللغات الست · التحقق من الإجابات · الحدّ k · التوصية · الانتهاء
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SURVEY_LANGS, RTL_LANGS, SURVEY_QUESTIONS, UI, SERVICE_NAME, SURVEY_SERVICES, cleanLang, isRtl,
  validateAnswers, summarize, publicView, staffView, isExpired, inviteExpiry, K_SHOW, REC_K, SURVEY_TTL_DAYS,
} from '../lib/survey/service-survey';

const GOOD = { q1: 4, q2: 'yes', q3: 5, q4: 3, q5: 4, q6: 9, q7: 'content', q7_note: '  ملاحظة  ' };

test('سبعة أسئلة بالمفاتيح الصحيحة وبالترتيب', () => {
  assert.equal(SURVEY_QUESTIONS.length, 7);
  assert.deepEqual(SURVEY_QUESTIONS.map((q) => q.key), ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7']);
});

test('كل سؤال مترجم لكل اللغات الست، ولا نص فارغاً', () => {
  for (const q of SURVEY_QUESTIONS) {
    for (const l of SURVEY_LANGS) {
      assert.ok(q.text[l] && q.text[l].trim().length > 3, `${q.key}/${l}`);
      for (const o of q.options || []) assert.ok(o.label[l], `${q.key}/${o.v}/${l}`);
      if (q.low) assert.ok(q.low[l], `${q.key} low ${l}`);
      if (q.high) assert.ok(q.high[l], `${q.key} high ${l}`);
    }
  }
});

test('واجهة كل لغة مكتملة المفاتيح نفسها', () => {
  const keys = Object.keys(UI.ar).sort();
  for (const l of SURVEY_LANGS) assert.deepEqual(Object.keys(UI[l]).sort(), keys, l);
  for (const l of SURVEY_LANGS) for (const k of keys) assert.ok(UI[l][k].trim(), `${l}.${k}`);
});

test('أسماء الخدمات مكتملة لكل الخدمات واللغات', () => {
  for (const s of SURVEY_SERVICES) for (const l of SURVEY_LANGS) assert.ok(SERVICE_NAME[s][l], `${s}/${l}`);
});

test('اللغات: الست، العربية والأردية من اليمين إلى اليسار فقط', () => {
  assert.deepEqual([...SURVEY_LANGS], ['ar', 'en', 'fr', 'ur', 'id', 'tr']);
  assert.deepEqual(RTL_LANGS, ['ar', 'ur']);
  assert.equal(isRtl('ar'), true); assert.equal(isRtl('ur'), true);
  for (const l of ['en', 'fr', 'id', 'tr'] as const) assert.equal(isRtl(l), false, l);
});

test('cleanLang: يقبل الرمز الأساسي ويرجع للعربية عند الغموض', () => {
  assert.equal(cleanLang('fr-FR'), 'fr');
  assert.equal(cleanLang('EN'), 'en');
  assert.equal(cleanLang('de'), 'ar');
  assert.equal(cleanLang(undefined, 'en'), 'en');
});

test('validateAnswers: الإجابة الكاملة تُقبل وتُنظَّف الملاحظة', () => {
  const r = validateAnswers(GOOD);
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.value.q7_note, 'ملاحظة'); assert.equal(r.value.q6, 9); }
});

test('validateAnswers: كل سؤال يُرفض عند قيمة خارج نطاقه', () => {
  const bad: [string, unknown][] = [
    ['q1', 0], ['q1', 6], ['q1', 3.5], ['q3', 'x'], ['q4', 9], ['q5', -1],
    ['q6', 11], ['q6', -1], ['q6', 7.2],
    ['q2', 'maybe'], ['q7', 'price-ish'],
  ];
  for (const [k, v] of bad) {
    const r = validateAnswers({ ...GOOD, [k]: v });
    assert.equal(r.ok, false, `${k}=${String(v)} يجب أن يُرفض`);
  }
});

test('validateAnswers: الحقول الناقصة تُرفض، والملاحظة الطويلة تُقصّ إلى 300', () => {
  assert.equal(validateAnswers(undefined).ok, false);
  assert.equal(validateAnswers('x').ok, false);
  const { q5: _omit, ...partial } = GOOD;
  assert.equal(validateAnswers(partial).ok, false);
  const long = validateAnswers({ ...GOOD, q7_note: 'ا'.repeat(500) });
  assert.equal(long.ok, true);
  if (long.ok) assert.equal(long.value.q7_note?.length, 300);
  const empty = validateAnswers({ ...GOOD, q7_note: '   ' });
  if (empty.ok) assert.equal(empty.value.q7_note, null);
});

test('summarize: المتوسطات والتوصية (9–10) والتوزيع', () => {
  const rows = [
    { q1: 5, q2: 'yes' as const, q6: 10, q7: 'content' },
    { q1: 3, q2: 'partly' as const, q6: 8, q7: 'content' },
    { q1: 4, q2: 'no' as const, q6: 9, q7: 'value' },
  ];
  const s = summarize(rows);
  assert.equal(s.n, 3);
  assert.equal(s.avg.q1, 4);
  assert.equal(s.promoters, 2);
  assert.equal(s.rec_share, 67);
  assert.deepEqual(s.q2, { yes: 1, partly: 1, no: 1 });
  assert.equal(s.q7.content, 2);
});

test('summarize: لا قسمة على صفر عند عدم وجود إجابات', () => {
  const s = summarize([]);
  assert.equal(s.n, 0); assert.equal(s.avg.q1, null); assert.equal(s.rec_share, null);
});

test('العامّة: لا متوسط قبل K=5 ولا نسبة توصية قبل 30', () => {
  assert.equal(K_SHOW, 5); assert.equal(REC_K, 30);
  const four = publicView(summarize(Array.from({ length: 4 }, () => ({ q1: 5, q6: 10 }))));
  assert.equal(four.avg_q1, null); assert.equal(four.n, null); assert.equal(four.below_quorum, true);
  const five = publicView(summarize(Array.from({ length: 5 }, () => ({ q1: 5, q6: 10 }))));
  assert.equal(five.avg_q1, 5); assert.equal(five.n, 5); assert.equal(five.rec_share, null);
  const thirty = publicView(summarize(Array.from({ length: 30 }, () => ({ q1: 4, q6: 10 }))));
  assert.equal(thirty.rec_share, 100);
});

test('العامّة لا تحوي أي حقل من الإجابات الفردية أو الأسئلة الأخرى', () => {
  const v = publicView(summarize(Array.from({ length: 35 }, () => ({ q1: 4, q2: 'yes' as const, q3: 3, q7: 'content', q6: 9 }))));
  assert.deepEqual(Object.keys(v).sort(), ['avg_q1', 'below_quorum', 'k', 'n', 'rec_k', 'rec_share']);
});

test('الطاقم يرى كل المتوسطات مع علامة الحد', () => {
  const s = staffView(summarize([{ q1: 4, q3: 4, q4: 4, q5: 4, q6: 7 }]));
  assert.equal(s.below_quorum, true);
  assert.equal(s.avg_flags.q1, true);
  assert.equal(s.avg_flags.q6, true);
  assert.equal(s.avg.q1, 4);
});

test('انتهاء الرابط وتاريخ الصلاحية الافتراضي 30 يومًا', () => {
  const now = Date.parse('2026-12-06T00:00:00Z');
  assert.equal(isExpired(new Date(now - 1000).toISOString(), now), true);
  assert.equal(isExpired(new Date(now + 1000).toISOString(), now), false);
  const def = Date.parse(inviteExpiry(undefined, now));
  assert.equal(def - now, SURVEY_TTL_DAYS * 86400000);
  assert.equal(Date.parse(inviteExpiry(7, now)) - now, 7 * 86400000);
  assert.equal(Date.parse(inviteExpiry(9999, now)) - now, SURVEY_TTL_DAYS * 86400000);
});
