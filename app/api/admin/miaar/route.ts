// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * /api/admin/miaar — «مِعيار — من أَثَر» للطاقم (م1 · مستقل تمامًا عن أي مشروع خارجي منذ «الفصل» 2026-11-02)
 *  GET → تغطية البنك (مستوى×مهارة×نوع مقابل الخطة) · الدعوات بعدّاداتها · آخر التقارير (أعداد القديم إن كان مضبوطًا)
 *  POST {action}
 *   invite_create {kind, label_ar, lang, exam_mode, purpose?, expires_at?, max_seats?, org_id?, program_id?, note?, recipients?}  → الدعوة + الرابط (+ روابط شخصية)
 *   invite_status {id, status: open|closed}
 *   cleanup_footprint {ids} · cleanup_purge {ids, with_results?, confirm} · cleanup_sessions {days} · cleanup_orphan_reports {days, confirm} → P77 «المكنسة» (مدير النظام)
 *   GET ?cleanup=1[&ids=..] → اقتراحات التنظيف + البصمة
 *   invite_mail {id, mode?: unsent|unopened|all, emails?} → P76 «رسول مِعيار»: إرسال الروابط بالبريد (شخصية: رمز جديد لكل مستلم مستحقّ · جماعية: إلى قائمة بريد)
 *   invite_create {… send_mail?: true, emails?} → يرسل الروابط فور الإنشاء
 *   retake_approve {email, note?} → موافقة إعادة اختبار
 *  لا يقرّر الذكاء الاصطناعي هنا شيئًا.
 */
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { readJson } from '../../../../lib/shield/body';
import { requireMfa } from '../../../../lib/shield/mfa'; /* P80 */
import { normalizeSite } from '../../../../lib/portal/open';
import { MIAAR_NAMES_AR } from '../../../../lib/miaar/registry';
import { bankCoverage } from '../../../../lib/miaar/bank';
import { createInvite, listInvites, setInviteStatus, shareText } from '../../../../lib/miaar/invites';
import { programLang } from '../../../../lib/preflight/model'; /* P100-A4 */
import { sendInviteMail, mailFreshLinks, parseEmails } from '../../../../lib/miaar/invite-mail'; /* P76 */
import { inviteFootprint, cleanupSuggestions, purgeInvites, purgeOrphanSessions, purgeOrphanReports } from '../../../../lib/miaar/cleanup'; /* P77 */

export const runtime = 'nodejs'; export const dynamic = 'force-dynamic'; export const maxDuration = 60;
const STAFF = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER', 'QUALITY_ANALYST'];
const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });
const siteOf = (req: Request) => normalizeSite(process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin);
async function ctx(req: Request) {
  const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL; const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!URL_ || !ANON || !SERVICE) return { error: bad('إعدادات الخادم غير مكتملة', 500) };
  const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const auth = req.headers.get('authorization') || ''; const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''; if (!token) return { error: bad('يلزم تسجيل الدخول', 401) };
  const userDb = createClient(URL_, ANON, { global: { headers: { Authorization: `Bearer ${token}` } } }); const { data } = await userDb.auth.getUser(token); if (!data?.user) return { error: bad('جلسة غير صالحة', 401) };
  const { data: prof } = await userDb.from('profiles').select('role,full_name').eq('id', data.user.id).maybeSingle(); const role = String((prof as any)?.role || '').toUpperCase();
  if (!STAFF.includes(role)) return { error: bad('غير مصرّح — للطاقم فقط', 403) };
  const mfa = await requireMfa(userDb, token, role); if (!mfa.ok) return { error: NextResponse.json({ success: false, error: mfa.error, code: mfa.code }, { status: mfa.status }) }; /* P80 */
  return { db, user: { id: data.user.id, email: String(data.user.email || '').toLowerCase(), role } };
}

export async function GET(req: Request) {
  const c = await ctx(req); if ('error' in c) return c.error; const { db } = c; const site = siteOf(req);
  const u = new URL(req.url);
  /* P68-ب: نسخة المصحّح من التقرير التفصيلي (بنصوص البنود) — للطاقم فقط */
  if (u.searchParams.get('detail')) { const { detailByCode } = await import('../../../../lib/miaar/detail'); const d = await detailByCode(db, String(u.searchParams.get('detail') || '').toUpperCase(), { withText: true }); return d ? NextResponse.json({ success: true, detail: d }, { headers: { 'Cache-Control': 'no-store' } }) : NextResponse.json({ success: false, error: 'not_found' }, { status: 404 }); }
  /* P68-ج: الجهات (الاسم + هل لها شعار) — لاختيار الجهة على بطاقة الدعوة */
  /* P100-A4: برامج نشطة مع لغتها (من FR_PROGRAMS الآن؛ programs.lang لاحقًا) — الدعوة ترث لغة البرنامج */
  if (u.searchParams.get('programs')) { const { data } = await db.from('programs').select('id,name_ar,name_en,start_date,end_date').order('start_date', { ascending: false }).limit(60); return NextResponse.json({ success: true, programs: ((data || []) as any[]).map((p) => ({ id: p.id, name_ar: p.name_ar || p.name_en || p.id, start_date: p.start_date || null, end_date: p.end_date || null, lang: programLang({ id: String(p.id) }) })) }); }
  if (u.searchParams.get('orgs')) { const { data } = await db.from('portal_organizations').select('id,name_ar,logo').eq('active', true).order('name_ar').limit(300); return NextResponse.json({ success: true, orgs: ((data || []) as any[]).map((o) => ({ id: o.id, name_ar: o.name_ar, logo: o.logo || null })) }, { headers: { 'Cache-Control': 'no-store' } }); }
  /* P77 «المكنسة»: الاقتراحات + بصمة دعوات بعينها (ids=a,b,c) */
  if (u.searchParams.get('cleanup')) { const ids = String(u.searchParams.get('ids') || '').split(',').filter(Boolean); const [sugg, fp] = await Promise.all([cleanupSuggestions(db), inviteFootprint(db, ids.length ? ids : [])]); return NextResponse.json({ success: true, suggestions: sugg, footprint: fp }, { headers: { 'Cache-Control': 'no-store' } }); }
  const [coverage, invites, reports, sessions] = await Promise.all([
    bankCoverage(db).catch(() => null), listInvites(db, site).catch(() => []),
    db.from('placement_reports').select('id, candidate_email, created_at, access_code, invite_id, report').order('created_at', { ascending: false }).limit(50),
    db.from('placement_secure_sessions').select('id, status', { count: 'exact', head: true }),
  ]);
  const latest = ((reports.data || []) as any[]).map((r) => ({ id: r.id, email: r.candidate_email, name: String(r.report?.بيانات_المتقدم?.الاسم || '—'), taken_at: r.created_at, code: r.access_code, demonstrated: r.report?.ملخص_التسكين?.المستوى_المثبت || r.report?.المستوى_العام || '—', entry: r.report?.ملخص_التسكين?.مستوى_الالتحاق_المقترح || '—', confidence: r.report?.ميزان_الثقة?.الرمز || null, confidence_ar: r.report?.ميزان_الثقة?.الدرجة || '—', percent: r.report?.النسبة_العامة ?? null, invite_id: r.invite_id, url: r.access_code ? `${site}/miaar/result/${r.access_code}` : null, legacy: !r.access_code }));
  return NextResponse.json({ success: true, names_ar: MIAAR_NAMES_AR, site, coverage, invites, latest, sessions: sessions.count || 0 }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const c = await ctx(req); if ('error' in c) return c.error; const { db, user } = c; const site = siteOf(req);
  const j = await readJson(req, { maxBytes: 1024 * 1024 }); if (!j.ok) return bad(j.error, j.status); const b = j.body as Record<string, unknown>;
  const action = String(b.action || '');
  if (action === 'invite_create') {
    /* P100-A4: لغة الدعوة ترث لغة البرنامج ما لم يُصرَّح بالتجاوز (lang_override) — دعوة فرنسا أُنشئت en واضطررنا لـ SQL */
    if (typeof b.program_id === 'string' && b.program_id && b.lang_override !== true) { const pl = programLang({ id: b.program_id }); if (pl !== 'ar') b.lang = pl; }
    const r = await createInvite(db, b, user.id, site); if (!r.ok) return bad(r.error);
    /* P76: إرسال فوري بالبريد إن طُلب — شخصية: الروابط المولَّدة للتوّ · جماعية: الرابط العام إلى قائمة emails */
    let mail: any = null;
    if (b.send_mail === true || b.send_mail === 'true') mail = r.invite.kind === 'personal' ? await mailFreshLinks(db, r.invite, r.links, { site }) : await sendInviteMail(db, r.invite.id, { site, emails: parseEmails(b.emails) });
    const base = r.invite.kind === 'personal' ? `أُنشئت ${r.links.length} دعوة شخصية — انسخ الروابط الآن؛ لا تُعرض الرموز مرة أخرى.` : 'أُنشئت الدعوة — انسخ الرابط أو نزّل الباركود أو اطبع الملصق.';
    return NextResponse.json({ success: true, invite: r.invite, url: r.url, links: r.links, share_text: shareText(r.invite, r.url), mail, note_ar: mail ? `${base} ${mail.ok ? mail.note_ar : `(البريد: ${mail.error})`}` : base });
  }
  if (action === 'cleanup_footprint') { const fp = await inviteFootprint(db, b.ids); return NextResponse.json({ success: true, footprint: fp }); } /* P77 */
  if (action === 'cleanup_purge') { const r = await purgeInvites(db, b.ids, user, { with_results: b.with_results === true, confirm: b.confirm }); if (!r.ok) return bad(r.error); return NextResponse.json({ success: true, ...r }); }
  if (action === 'cleanup_sessions') { const r = await purgeOrphanSessions(db, user, Number(b.days) || 30); if (!r.ok) return bad(r.error); return NextResponse.json({ success: true, ...r }); }
  if (action === 'cleanup_orphan_reports') { const r = await purgeOrphanReports(db, user, Number(b.days) || 30, b.confirm); if (!r.ok) return bad(r.error); return NextResponse.json({ success: true, ...r }); }
  if (action === 'invite_mail') { /* P76 */
    const r = await sendInviteMail(db, b.id, { site, mode: b.mode as any, emails: parseEmails(b.emails) }); if (!r.ok) return bad(r.error);
    return NextResponse.json({ success: true, mail: r, note_ar: r.note_ar });
  }
  if (action === 'invite_status') { const ok = await setInviteStatus(db, b.id, b.status); return ok ? NextResponse.json({ success: true }) : bad('تعذّر تغيير حالة الدعوة'); }
  if (action === 'retake_approve') {
    const email = String(b.email || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return bad('بريد غير صالح');
    const r = await db.from('test_retake_approvals').insert({ email, approved_by: user.id, note: String(b.note || '').slice(0, 300) || null }); if (r.error) return bad(r.error.message);
    return NextResponse.json({ success: true, note_ar: `أُذن لـ ${email} بإعادة الاختبار مرة واحدة.` });
  }
  return bad('إجراء غير معروف');
}
