// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/* P100-A5 «فحص الإقلاع» — الحكم النقيّ على حالات مجموعة فرنسا الحقيقيّة (29/11/2026) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessPreflight, programLang, daysBetween } from '../lib/preflight/model';
import type { PfInput } from '../lib/preflight/model';
import { FRANCE } from '../lib/cohorts/france';

const base = (): PfInput => ({
  program: { id: FRANCE.programId, name_ar: 'الانغماس اللغوي — مجموعة فرنسا (أ. عمرو سنبل) — ديسمبر 2026', start_date: '2026-12-06', end_date: '2026-12-26', status: 'PUBLISHED' },
  enrollments: Array.from({ length: 12 }, (_, i) => ({ email: `s${i}@ex.fr`, status: 'approved', classroom_id: null })),
  classrooms: [{ id: 'c1', program_id: FRANCE.programId, trainer_id: 't1', code: 'FR-ALL' }],
  invites: [{ id: 'i1', code: 'XZ89FDXX', kind: 'personal', label_ar: 'الانغماس اللغوي — مجموعة فرنسا', lang: 'fr', program_id: FRANCE.programId, expires_at: '2026-12-03T23:59:00Z' }],
  recipients: Array.from({ length: 12 }, (_, i) => ({ invite_id: 'i1', email: `s${i}@ex.fr`, mailed_at: '2026-11-29T07:11:00Z', opened_at: null, started_at: null, report_id: i < 9 ? `r${i}` : null })),
  clockEnabled: true,
  clockEvents: [
    { kind: 'remind', due_date: '2026-11-29', status: 'done', done_at: '2026-11-29T06:26:00Z', result: { sent: { participants: 12, trainers: 1, admins: 1 } } },
    { kind: 'start', due_date: '2026-12-06', status: 'pending', done_at: null }, { kind: 'evaluate', due_date: '2026-12-27', status: 'pending', done_at: null },
    { kind: 'followup', due_date: '2027-01-25', status: 'pending', done_at: null }, { kind: 'impact', due_date: '2027-03-26', status: 'pending', done_at: null },
  ],
  clockLastRunAt: '2026-11-29T06:26:00Z',
  links: [{ kind: 'DAILY', code: 'FRDAILY', opens_at: '2026-12-06T05:00:00Z', closes_at: '2026-12-24T20:59:00Z', active: true, lang: 'en' }, { kind: 'FINAL', code: 'FRFINAL', opens_at: '2026-12-20T05:00:00Z', closes_at: '2026-12-31T20:59:00Z', active: true, lang: 'en' }],
  sessions: Array.from({ length: 15 }, (_, i) => ({ session_date: `2026-12-${String(6 + i).padStart(2, '0')}`, status: 'open' })),
  mail: { total7d: 42, failed7d: 0, lastOkAt: '2026-11-29T07:11:00Z' },
  env: { resend: true, cron: true, service: true },
  marks: {}, authMailTest: null, today: '2026-11-29',
});

test('لغة المجموعة: فرنسا → fr، غيرها → ar ما لم تُحدَّد', () => {
  assert.equal(programLang({ id: FRANCE.programId }), 'fr'); assert.equal(programLang({ id: 'x' }), 'ar'); assert.equal(programLang({ id: 'x' }, 'en'), 'en');
  assert.equal(daysBetween('2026-11-29', '2026-12-06'), 7);
});

test('صباح 29/11 كما كان فعلًا: كلّ شيء آليّ سليم، والإقرارات اليدويّة وحدها تمنع «جاهز للإقلاع»', () => {
  const r = assessPreflight(base());
  assert.equal(r.fails, 0, JSON.stringify(r.checks.filter((c) => c.status === 'fail')));
  assert.equal(r.verdict, 'hold'); assert.equal(r.manual, 5, 'اختبار البريد + 4 إقرارات');
  assert.equal(r.daysToStart, 7);
  const t7 = r.checks.find((c) => c.id === 'clock-t7')!; assert.equal(t7.status, 'ok'); assert.match(t7.detail, /12 من 12/);
  const daily = r.checks.find((c) => c.id === 'link-DAILY')!; assert.equal(daily.status, 'warn', 'رابط en لمجموعة fr → تنبيه'); assert.match(daily.detail, /en/);
});

test('ما ضبطناه اليوم بالـSQL كان يجب أن يمنع: دعوة en لبرنامج فرنسيّ = fail مع سطر الإصلاح', () => {
  const inp = base(); inp.invites[0].lang = 'en';
  const r = assessPreflight(inp); const c = r.checks.find((x) => x.id === 'inv-lang-XZ89FDXX')!;
  assert.equal(c.status, 'fail'); assert.match(c.fix || '', /lang='fr'/); assert.equal(r.verdict, 'stop');
});

test('مستلمون بلا بريد ومستلمون خارج التسجيلات', () => {
  const inp = base(); inp.recipients.push({ invite_id: 'i1', email: null, mailed_at: null, opened_at: null, started_at: null, report_id: null }, { invite_id: 'i1', email: 'ghost@ex.fr', mailed_at: null, opened_at: null, started_at: null, report_id: null });
  const r = assessPreflight(inp);
  assert.equal(r.checks.find((x) => x.id === 'inv-rec-XZ89FDXX')!.status, 'fail');
  assert.match(r.checks.find((x) => x.id === 'inv-enr-XZ89FDXX')!.detail, /1 في الدعوة/);
});

test('الساعة: متوقّفة أو أحداث ناقصة أو T-7 فات بلا تنفيذ → يمنع', () => {
  const a = base(); a.clockEnabled = false; assert.equal(assessPreflight(a).checks.find((x) => x.id === 'clock-on')!.status, 'fail');
  const b = base(); b.clockEvents = b.clockEvents.filter((e) => e.kind !== 'start'); assert.match(assessPreflight(b).checks.find((x) => x.id === 'clock-ev')!.detail, /start/);
  const c = base(); c.clockEvents[0] = { ...c.clockEvents[0], status: 'pending', done_at: null, result: null }; c.today = '2026-11-30'; assert.equal(assessPreflight(c).checks.find((x) => x.id === 'clock-t7')!.status, 'fail');
  const d = base(); d.clockEvents[0].result = { sent: { participants: 9 } }; assert.equal(assessPreflight(d).checks.find((x) => x.id === 'clock-t7')!.status, 'warn', 'وصل 9 من 12');
});

test('الإقرارات اليدويّة واختبار البريد: مكتملة → go؛ إقرار أقدم من 60 يومًا يعود «يحتاج إقرارك»', () => {
  const inp = base(); inp.links = inp.links.map((l) => ({ ...l, lang: 'fr', closes_at: l.kind === 'DAILY' ? '2026-12-26T20:59:00Z' : l.closes_at }));
  for (const k of ['smtp', 'magic_tpl', 'rate_limit', 'redirect']) inp.marks[k] = { at: '2026-11-29T09:00:00Z', by: 'owner@athar-portal.com' };
  inp.authMailTest = { at: '2026-11-29T09:05:00Z', ok: true, detail: 'قَبِل Supabase الإرسال' };
  const r = assessPreflight(inp); assert.equal(r.verdict, 'go', JSON.stringify(r.checks.filter((c) => c.status !== 'ok' && c.status !== 'na')));
  inp.marks.smtp = { at: '2026-09-01T09:00:00Z', by: 'x' }; const r2 = assessPreflight(inp); assert.equal(r2.checks.find((c) => c.id === 'manual-smtp')!.status, 'manual'); assert.equal(r2.verdict, 'hold');
  inp.authMailTest = { at: '2026-11-29T09:05:00Z', ok: false, detail: 'Email address not authorized' }; assert.equal(assessPreflight(inp).verdict, 'stop');
});

test('بلا تسجيلات معتمدة أو بلا مفتاح Resend → لا تنطلق', () => {
  const a = base(); a.enrollments = []; assert.equal(assessPreflight(a).checks.find((x) => x.id === 'enroll')!.status, 'fail');
  const b = base(); b.env.resend = false; assert.equal(assessPreflight(b).verdict, 'stop');
});

/* P100-A1: حارس الإنهاء المبكّر — القاعدة النقيّة */
import { isEarlyFinish, MIN_VALID_ANSWERS } from '../lib/miaar/engine';
test('P100-A1 early finish: quit with < 8 answers only', () => {
  assert.equal(MIN_VALID_ANSWERS, 8);
  assert.equal(isEarlyFinish('quit', 1, false), true);
  assert.equal(isEarlyFinish('quit', 7, false), true);
  assert.equal(isEarlyFinish('quit', 8, false), false);
  assert.equal(isEarlyFinish('time', 1, false), false);      // انتهاء الوقت ليس إنهاءً مبكّرًا
  assert.equal(isEarlyFinish('completed', 3, false), false);
  assert.equal(isEarlyFinish('quit', 2, true), false);       // نهاية المستوى خارج القاعدة
});
