// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateVoice, publicQuotes, overDailyLimit, startOfRiyadhDayMs, VOICE_K, type VoiceRow } from '../lib/voices/voices';

const base = { kind: 'learner', about: 'athar', body: 'تجربتي مع أَثَر كانت واضحة ومفيدة لي جدًا في متابعة دروسي.', consent_name: false, display_name: null, consent_publish: false, media_id: null };

test('validateVoice: يقبل رأيًا صحيحًا بلا موافقة نشر (يبقى للإدارة)', () => {
  const r = validateVoice(base);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value.consent_publish, false);
});

test('validateVoice: يرفض النوع والموضوع غير المعروفين', () => {
  assert.equal(validateVoice({ ...base, kind: 'admin' }).ok, false);
  assert.equal(validateVoice({ ...base, about: 'x' }).ok, false);
});

test('validateVoice: طول النص بين 20 و1500', () => {
  assert.equal(validateVoice({ ...base, body: 'قصير' }).ok, false);
  assert.equal(validateVoice({ ...base, body: 'ا'.repeat(1501) }).ok, false);
  assert.equal(validateVoice({ ...base, body: 'ا'.repeat(200) }).ok, true);
});

test('validateVoice: الاسم لا يُحفظ دون موافقة الكاتب عليه', () => {
  const r = validateVoice({ ...base, consent_name: false, display_name: 'سارة' });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value.display_name, null);
});

test('validateVoice: الموافقة على الاسم تتطلب اسمًا', () => {
  assert.equal(validateVoice({ ...base, consent_name: true, display_name: '   ' }).ok, false);
  assert.equal(validateVoice({ ...base, consent_name: true, display_name: 'س'.repeat(41) }).ok, false);
  const ok = validateVoice({ ...base, consent_name: true, display_name: 'سارة' });
  assert.equal(ok.ok, true);
});

test('validateVoice: يزيل محارف التحكم ويضغط المسافات', () => {
  const r = validateVoice({ ...base, body: 'تجربة\u0007   جميلة   جدًا\n\nوهادفة فعلًا للجميع هنا' });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value.body.includes('\u0007'), false);
});

const row = (i: number, over: Partial<VoiceRow> = {}): VoiceRow => ({
  id: `v${i}`, user_id: `u${i}`, kind: 'learner', about: 'athar', body: 'رأي رقم ' + i + ' عن أَثَر وتجربته الكاملة.',
  consent_name: true, display_name: `اسم ${i}`, consent_publish: true, media_id: null,
  status: 'approved', created_at: `2026-12-0${(i % 9) + 1}T10:00:00Z`, ...over,
});

test('publicQuotes: لا شيء قبل بلوغ K آراء معتمدة', () => {
  const rows = Array.from({ length: VOICE_K - 1 }, (_, i) => row(i));
  const out = publicQuotes(rows);
  assert.equal(out.ready, false);
  assert.deepEqual(out.quotes, []);
});

test('publicQuotes: يعرض عند K مع العدد الإجمالي للمعتمدة، ويحجب المعرّف والبريد', () => {
  const rows = Array.from({ length: VOICE_K }, (_, i) => row(i));
  const out = publicQuotes(rows);
  assert.equal(out.ready, true);
  assert.equal(out.total, VOICE_K);
  assert.equal(out.quotes.length, VOICE_K);
  for (const q of out.quotes) {
    assert.equal(Object.keys(q).includes('user_id'), false);
    assert.equal(Object.keys(q).includes('email'), false);
  }
});

test('publicQuotes: لا يعرض الرأي غير المعتمد أو غير الموافق على النشر', () => {
  const rows = [
    ...Array.from({ length: VOICE_K }, (_, i) => row(i)),
    row(90, { status: 'pending' }),
    row(91, { status: 'rejected' }),
    row(92, { consent_publish: false }),
  ];
  const out = publicQuotes(rows);
  assert.equal(out.quotes.length, VOICE_K);
  assert.equal(out.quotes.some(q => q.id === 'v90' || q.id === 'v91' || q.id === 'v92'), false);
});

test('publicQuotes: الاسم يظهر فقط حين يوافق الكاتب', () => {
  const rows = Array.from({ length: VOICE_K }, (_, i) => row(i, i === 0 ? { consent_name: false, display_name: 'سرّي' } : {}));
  const out = publicQuotes(rows);
  const first = out.quotes.find(q => q.id === 'v0');
  assert.ok(first);
  assert.equal(first!.name, null);
  assert.ok(out.quotes.some(q => q.name === 'اسم 1'));
});

test('startOfRiyadhDayMs: بداية اليوم بتوقيت الرياض (UTC+3)', () => {
  // 21:30 UTC = 00:30 الرياض في اليوم التالي، فتكون البداية 21:00 UTC
  assert.equal(startOfRiyadhDayMs(Date.parse('2026-12-04T21:30:00Z')), Date.parse('2026-12-04T21:00:00Z'));
  // 20:59 UTC = 23:59 الرياض، فتكون البداية في اليوم السابق 21:00 UTC
  assert.equal(startOfRiyadhDayMs(Date.parse('2026-12-04T20:59:00Z')), Date.parse('2026-12-03T21:00:00Z'));
});

test('overDailyLimit: حدّ ثلاثة آراء في اليوم', () => {
  assert.equal(overDailyLimit(2), false);
  assert.equal(overDailyLimit(3), true);
});
