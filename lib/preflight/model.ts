// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/* P100-A5 */
/**
 * «فحص الإقلاع» — قبل انطلاق أيّ برنامج/مجموعة: قائمة تحقّق آليّة تُجيب «هل كلّ ما تعتمد عليه الطالبة صباح اليوم الأوّل يعمل؟»
 *  وُلد من مجموعة فرنسا (29/11/2026): SMTP الدخول لم يكن مفعَّلًا، لغة الدعوة en لبرنامج فرنسيّ، 3 مستلمات بلا بريد، عدّاد «فُتح» لا يطابق الواقع.
 *  هذا الملفّ نقيّ (بلا قاعدة بيانات) — المدخلات تُجمع في /api/admin/preflight، والحكم هنا قابل للاختبار.
 *  البنود ثلاثة أنواع: آليّ (من البيانات) · اختبار فعليّ (بريد الدخول) · إقرار يدويّ (ما لا تراه القاعدة: قالب Magic Link، حدّ الرسائل/ساعة).
 */
import { FR_PROGRAMS } from '../evaluation/fr';

export type PfStatus = 'ok' | 'warn' | 'fail' | 'na' | 'manual';
export type PfGroup = 'people' | 'miaar' | 'clock' | 'evaluate' | 'attendance' | 'mail' | 'auth';
export type PfCheck = { id: string; group: PfGroup; label: string; status: PfStatus; detail: string; href?: string; fix?: string; manual?: boolean };
export type PfMark = { at: string; by: string; note?: string };

export type PfProgram = { id: string; name_ar: string; start_date?: string | null; end_date?: string | null; status?: string | null; cefr_level?: string | null; location_ar?: string | null };
export type PfEnrollment = { email: string | null; status: string | null; placement_level?: string | null; classroom_id?: string | null };
export type PfClassroom = { id: string; program_id: string; trainer_id?: string | null; code?: string | null };
export type PfInvite = { id: string; code: string; kind: string; label_ar: string; lang: string | null; program_id: string | null; expires_at: string | null; closed_at?: string | null };
export type PfRecipient = { invite_id: string; email: string | null; mailed_at: string | null; opened_at: string | null; started_at: string | null; report_id: string | null; invalid?: boolean };
export type PfClockEvent = { kind: string; due_date: string; status: string; done_at: string | null; result?: any };
export type PfLink = { kind: string; code: string; opens_at: string | null; closes_at: string | null; active: boolean | null; lang?: string | null; classroom_id?: string | null };
export type PfSession = { session_date: string; status: string };
export type PfMailStat = { total7d: number; failed7d: number; lastOkAt: string | null };

export type PfInput = {
  program: PfProgram;
  enrollments: PfEnrollment[];
  classrooms: PfClassroom[];
  invites: PfInvite[];
  recipients: PfRecipient[];
  clockEnabled: boolean;
  clockEvents: PfClockEvent[];
  clockLastRunAt: string | null;      /* آخر حدث نُفِّذ في أيّ برنامج — دليل أنّ الكرون حيّ */
  links: PfLink[];
  sessions: PfSession[];
  mail: PfMailStat;
  env: { resend: boolean; cron: boolean; service: boolean };
  marks: Record<string, PfMark>;      /* إقرارات يدويّة: smtp · magic_tpl · rate_limit · redirect */
  authMailTest?: { at: string; ok: boolean; detail: string } | null;
  today?: string;                     /* YYYY-MM-DD للاختبار */
  lang?: string;                      /* لغة المجموعة إن عُرفت (fr لبرامج FR_PROGRAMS) */
};

export const GROUP_AR: Record<PfGroup, string> = {
  people: 'الناس', miaar: 'مِعيار', clock: 'ساعة البرنامج', evaluate: 'روابط التقييم', attendance: 'الحضور', mail: 'قناة البريد', auth: 'دخول الطالبات',
};
export const STATUS_AR: Record<PfStatus, string> = { ok: 'سليم', warn: 'تنبيه', fail: 'يمنع الانطلاق', na: 'لا ينطبق', manual: 'يحتاج إقرارك' };
export const MANUAL_KEYS = ['smtp', 'magic_tpl', 'rate_limit', 'redirect'] as const;
export type ManualKey = typeof MANUAL_KEYS[number];
export const MANUAL_AR: Record<ManualKey, { label: string; hint: string; href: string }> = {
  smtp: { label: 'SMTP مخصّص لبريد الدخول (Supabase Auth)', hint: 'بلا SMTP مخصّص: 3–4 رسائل/ساعة ولا تصل إلّا لأعضاء الفريق — يسقط دخول المجموعة صباح اليوم الأوّل', href: 'https://supabase.com/dashboard/project/_/auth/smtp' },
  magic_tpl: { label: 'قالب Magic Link بلغة المجموعة', hint: 'الموضوع والنصّ بالفرنسيّة/العربيّة/الإنجليزيّة، والزرّ يعود إلى صفحة المجموعة', href: 'https://supabase.com/dashboard/project/_/auth/templates' },
  rate_limit: { label: 'حدّ رسائل Auth ≥ 100/ساعة', hint: 'الافتراضيّ 30؛ مجموعة من 12 مع إعادة محاولات تتجاوزه بسهولة', href: 'https://supabase.com/dashboard/project/_/auth/rate-limits' },
  redirect: { label: 'Site URL وRedirect URLs تشمل الموقع/**', hint: 'وإلّا يعود رابط الدخول إلى الصفحة الرئيسيّة لا إلى صفحة المجموعة', href: 'https://supabase.com/dashboard/project/_/auth/url-configuration' },
};

export const programLang = (p: { id: string }, explicit?: string | null): string => (explicit || (FR_PROGRAMS.includes(p.id) ? 'fr' : 'ar'));
const lower = (s: string | null | undefined) => String(s || '').trim().toLowerCase();
const isEmail = (s: string | null | undefined) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower(s));
export function daysBetween(a: string, b: string): number { const d = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); return Math.round((d(b) - d(a)) / 86400000); }
const fmtD = (iso: string | null | undefined) => (iso ? String(iso).slice(0, 10) : '—');

export function assessPreflight(inp: PfInput): { checks: PfCheck[]; score: number; fails: number; warns: number; manual: number; verdict: 'go' | 'hold' | 'stop'; daysToStart: number | null } {
  const p = inp.program; const today = inp.today || new Date().toISOString().slice(0, 10); const lang = programLang(p, inp.lang);
  const checks: PfCheck[] = []; const add = (c: PfCheck) => checks.push(c);
  const daysToStart = p.start_date ? daysBetween(today, p.start_date) : null;

  /* ───── الناس ───── */
  const approved = inp.enrollments.filter((e) => lower(e.status) === 'approved');
  const noEmail = approved.filter((e) => !isEmail(e.email));
  add({ id: 'enroll', group: 'people', label: 'تسجيلات معتمدة', status: approved.length ? 'ok' : 'fail', detail: approved.length ? `${approved.length} معتمدًا` : 'لا تسجيلات معتمدة — لن يصل بريد الانطلاق لأحد', href: '/admin/enrollments' });
  if (noEmail.length) add({ id: 'enroll-email', group: 'people', label: 'تسجيلات بلا بريد صالح', status: 'fail', detail: `${noEmail.length} بلا بريد — لا بريد انطلاق ولا رابط دخول`, href: '/admin/enrollments', fix: 'أكمل البريد أو اعتمد واتساب/QR شخصيًّا' });
  const rooms = inp.classrooms.filter((c) => c.program_id === p.id);
  add({ id: 'rooms', group: 'people', label: 'شعبة ومدرّب', status: !rooms.length ? 'fail' : rooms.some((r) => !r.trainer_id) ? 'warn' : 'ok', detail: !rooms.length ? 'لا شعبة — الحضور والتقييم يحتاجان شعبة' : `${rooms.length} شعبة${rooms.some((r) => !r.trainer_id) ? ' · بعضها بلا مدرّب' : ''}`, href: '/admin/management?tab=rooms' });
  const unplaced = approved.filter((e) => !e.classroom_id);
  if (approved.length && unplaced.length) add({ id: 'placed', group: 'people', label: 'التسكين في الشعب', status: daysToStart !== null && daysToStart <= 1 ? 'warn' : 'na', detail: `${unplaced.length} من ${approved.length} بلا شعبة بعد${daysToStart !== null && daysToStart > 1 ? ' (طبيعيّ قبل اكتمال مِعيار)' : ''}`, href: '/admin/placements' });

  /* ───── مِعيار ───── */
  const invites = inp.invites.filter((i) => i.program_id === p.id || lower(i.label_ar).includes(lower(p.name_ar).slice(0, 12)));
  if (!invites.length) add({ id: 'invite', group: 'miaar', label: 'دعوة مِعيار للبرنامج', status: 'warn', detail: 'لا دعوة مرتبطة — التسكين بالمستوى سيكون يدويًّا', href: '/admin/miaar/invites' });
  for (const inv of invites) {
    const rs = inp.recipients.filter((r) => r.invite_id === inv.id);
    const il = lower(inv.lang) || 'ar';
    add({ id: `inv-lang-${inv.code}`, group: 'miaar', label: `لغة الدعوة ${inv.code}`, status: il === lang ? 'ok' : 'fail', detail: il === lang ? `${il} = لغة المجموعة` : `الدعوة ${il} والمجموعة ${lang} — الرسالة والواجهة ستخرجان بلغة أخرى`, href: '/admin/miaar/invites', fix: `update placement_invites set lang='${lang}' where code='${inv.code}'` });
    if (inv.expires_at && p.start_date && inv.expires_at.slice(0, 10) > p.start_date) add({ id: `inv-exp-${inv.code}`, group: 'miaar', label: `مهلة الدعوة ${inv.code}`, status: 'warn', detail: `تنتهي ${fmtD(inv.expires_at)} بعد انطلاق البرنامج ${fmtD(p.start_date)} — التسكين قبل اليوم الأوّل غير مضمون`, href: '/admin/miaar/invites' });
    if (inv.kind === 'personal') {
      const bad = rs.filter((r) => !isEmail(r.email)); const unmailed = rs.filter((r) => isEmail(r.email) && !r.mailed_at); const done = rs.filter((r) => r.report_id).length; const invalid = rs.filter((r) => r.invalid).length; const notDone = rs.length - done;
      add({ id: `inv-rec-${inv.code}`, group: 'miaar', label: `مستلمو ${inv.code}`, status: bad.length ? 'fail' : unmailed.length ? 'warn' : 'ok', detail: `${rs.length} مستلمًا · ${done} أنهى${invalid ? ` (منها ${invalid} غير صالح)` : ''} · ${notDone} لم يُنهِ · ${unmailed.length} لم يُراسَل · ${bad.length} بلا بريد`, href: '/admin/miaar/invites', fix: bad.length ? 'أضف بريدهم أو أرسل رابطًا شخصيًّا عبر واتساب' : unmailed.length ? '«رسول مِعيار» → لمن لم يُرسل له بعد' : undefined });
      const enrolledEmails = new Set(approved.map((e) => lower(e.email)).filter(Boolean));
      const notEnrolled = rs.filter((r) => isEmail(r.email) && !enrolledEmails.has(lower(r.email)));
      if (notEnrolled.length) add({ id: `inv-enr-${inv.code}`, group: 'miaar', label: 'مستلمون بلا تسجيل', status: 'warn', detail: `${notEnrolled.length} في الدعوة وليسوا في التسجيلات المعتمدة — لن يصلهم بريد الانطلاق`, href: '/admin/enrollments' });
      if (daysToStart !== null && daysToStart <= 2 && rs.length && done < rs.length) add({ id: `inv-done-${inv.code}`, group: 'miaar', label: 'اكتمال مِعيار قبل الانطلاق', status: 'warn', detail: `${rs.length - done} لم ينهِ — سكّنهم مبدئيًّا أو ذكّرهم اليوم`, href: '/admin/miaar/ledger' });
    }
  }

  /* ───── الساعة ───── */
  add({ id: 'clock-on', group: 'clock', label: 'الساعة مفعَّلة', status: inp.clockEnabled ? 'ok' : 'fail', detail: inp.clockEnabled ? 'تعمل تلقائيًّا كلّ صباح' : 'متوقّفة — لا تذكير ولا بريد انطلاق', href: '/admin/clock' });
  const ev = (k: string) => inp.clockEvents.find((e) => e.kind === k);
  const kinds = ['remind', 'start', 'evaluate', 'followup', 'impact'];
  const missing = kinds.filter((k) => !ev(k));
  add({ id: 'clock-ev', group: 'clock', label: 'أحداث البرنامج مولَّدة', status: missing.length ? 'fail' : 'ok', detail: missing.length ? `ناقصة: ${missing.join(' · ')} — اضغط «توليد الأحداث»` : 'خمسة أحداث من تواريخ البرنامج', href: '/admin/clock' });
  const r7 = ev('remind'); if (r7) {
    const sent = Number(r7.result?.sent?.participants ?? NaN);
    const st: PfStatus = r7.status === 'done' ? (Number.isFinite(sent) && sent < approved.length ? 'warn' : 'ok') : r7.status === 'skipped' || r7.status === 'failed' ? 'warn' : r7.due_date < today ? 'fail' : 'ok';
    add({ id: 'clock-t7', group: 'clock', label: 'تذكير T-7', status: st, detail: r7.status === 'done' ? `نُفِّذ ${fmtD(r7.done_at)} · وصل ${Number.isFinite(sent) ? sent : '?'} من ${approved.length}` : r7.status === 'pending' ? (r7.due_date < today ? `كان مستحقًّا ${r7.due_date} ولم يُنفَّذ — الكرون؟` : `مستحقّ ${r7.due_date}`) : `${r7.status}${r7.result?.error ? ' · ' + r7.result.error : ''}`, href: '/admin/clock' });
  }
  const lastRun = inp.clockLastRunAt ? daysBetween(inp.clockLastRunAt.slice(0, 10), today) : null;
  add({ id: 'clock-cron', group: 'clock', label: 'الكرون اليوميّ حيّ', status: !inp.env.cron ? 'fail' : lastRun === null ? 'warn' : lastRun <= 2 ? 'ok' : 'warn', detail: !inp.env.cron ? 'CRON_SECRET غير مضبوط في Vercel' : lastRun === null ? 'لم يُنفَّذ أيّ حدث بعد — لا دليل على حياة الكرون' : `آخر تنفيذ قبل ${lastRun} يوم`, href: '/admin/health' });

  /* ───── روابط التقييم ───── */
  const L = (k: string) => inp.links.filter((l) => l.kind === k && l.active !== false);
  for (const [k, label] of [['DAILY', 'الرابط اليوميّ'], ['FINAL', 'الرابط الختاميّ']] as const) {
    const ls = L(k);
    if (!ls.length) { add({ id: `link-${k}`, group: 'evaluate', label, status: k === 'DAILY' ? 'fail' : 'warn', detail: 'لا رابط فعّال — لا QR ولا استبيان', href: '/admin/evaluation-links' }); continue; }
    const l = ls[0]; const o = l.opens_at ? l.opens_at.slice(0, 10) : null; const c = l.closes_at ? l.closes_at.slice(0, 10) : null;
    const probs: string[] = [];
    if (k === 'DAILY' && p.start_date && o && o > p.start_date) probs.push(`يفتح ${o} بعد البداية ${p.start_date}`);
    if (k === 'DAILY' && p.end_date && c && c < p.end_date) probs.push(`يُغلق ${c} قبل النهاية ${p.end_date}`);
    if (k === 'FINAL' && p.end_date && c && c < p.end_date) probs.push(`يُغلق ${c} قبل آخر يوم`);
    if (lower(l.lang) === 'en' && lang === 'fr') probs.push('لغة الرابط en — ستُفرض الإنجليزيّة على المتصفّح الفرنسيّ');
    add({ id: `link-${k}`, group: 'evaluate', label: `${label} ${l.code}`, status: probs.length ? 'warn' : 'ok', detail: probs.length ? probs.join(' · ') : `نافذة ${o || '∞'} → ${c || '∞'} (الرياض)`, href: '/admin/evaluation-links' });
  }

  /* ───── الحضور ───── */
  const sessions = inp.sessions; const future = sessions.filter((s) => s.session_date >= today);
  const expected = p.start_date && p.end_date ? Math.max(1, Math.round(daysBetween(p.start_date, p.end_date) * 5 / 7)) : null;
  add({ id: 'att', group: 'attendance', label: 'جلسات الحضور (QR)', status: !sessions.length ? 'warn' : expected && sessions.length < expected * 0.6 ? 'warn' : 'ok', detail: !sessions.length ? 'لا جلسات مجدولة — تُنشأ يدويًّا كلّ صباح' : `${sessions.length} جلسة (${future.length} قادمة)${expected ? ` · المتوقَّع ≈${expected}` : ''}`, href: '/admin/attendance' });

  /* ───── البريد ───── */
  add({ id: 'mail-key', group: 'mail', label: 'مفتاح Resend', status: inp.env.resend ? 'ok' : 'fail', detail: inp.env.resend ? 'مضبوط' : 'RESEND_API_KEY غائب — لا بريد إطلاقًا', href: '/admin/health' });
  add({ id: 'mail-7d', group: 'mail', label: 'تسليم آخر 7 أيام', status: inp.mail.failed7d === 0 ? (inp.mail.total7d ? 'ok' : 'warn') : inp.mail.failed7d / Math.max(1, inp.mail.total7d) > 0.1 ? 'fail' : 'warn', detail: `${inp.mail.total7d} رسالة · ${inp.mail.failed7d} فشلت${inp.mail.lastOkAt ? ` · آخر نجاح ${inp.mail.lastOkAt.slice(0, 16).replace('T', ' ')}` : ''}`, href: '/admin/outreach' });

  /* ───── دخول الطالبات (Auth) ───── */
  if (inp.authMailTest) add({ id: 'auth-test', group: 'auth', label: 'اختبار فعليّ لبريد الدخول', status: inp.authMailTest.ok ? 'ok' : 'fail', detail: `${inp.authMailTest.detail} · ${inp.authMailTest.at.slice(0, 16).replace('T', ' ')}`, href: '/admin/preflight' });
  else add({ id: 'auth-test', group: 'auth', label: 'اختبار فعليّ لبريد الدخول', status: 'manual', detail: 'اضغط «اختبر بريد الدخول» — يرسل رابط دخول حقيقيًّا إلى عنوان الفحص عبر SMTP المضبوط', manual: true });
  for (const k of MANUAL_KEYS) {
    const m = inp.marks[k]; const stale = m ? daysBetween(m.at.slice(0, 10), today) > 60 : false;
    add({ id: `manual-${k}`, group: 'auth', label: MANUAL_AR[k].label, status: m && !stale ? 'ok' : 'manual', detail: m ? `أقرّه ${m.by} في ${m.at.slice(0, 10)}${stale ? ' — قديم، أعد التحقّق' : ''}${m.note ? ' · ' + m.note : ''}` : MANUAL_AR[k].hint, href: MANUAL_AR[k].href, manual: true });
  }

  const fails = checks.filter((c) => c.status === 'fail').length; const warns = checks.filter((c) => c.status === 'warn').length; const manual = checks.filter((c) => c.status === 'manual').length;
  const applicable = checks.filter((c) => c.status !== 'na').length; const ok = checks.filter((c) => c.status === 'ok').length;
  const score = applicable ? Math.round((ok / applicable) * 100) : 0;
  const verdict = fails ? 'stop' : manual || warns ? 'hold' : 'go';
  return { checks, score, fails, warns, manual, verdict, daysToStart };
}

export const VERDICT_AR: Record<'go' | 'hold' | 'stop', { label: string; hint: string }> = {
  go: { label: 'جاهز للإقلاع', hint: 'كلّ البنود سليمة ومُقرَّة' },
  hold: { label: 'جاهز بتحفّظ', hint: 'تنبيهات أو إقرارات ناقصة — راجعها قبل اليوم الأوّل' },
  stop: { label: 'لا تنطلق', hint: 'بند واحد على الأقلّ يمنع — أصلحه ثمّ أعد الفحص' },
};
