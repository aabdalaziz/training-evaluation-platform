// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/* P100-A5 */
/**
 * /api/admin/preflight — «فحص الإقلاع» لبرنامج
 *  GET  ?program=<uuid>                      → جمع المدخلات بمفتاح الخدمة + الحكم (lib/preflight/model)
 *  POST { action:'mark', program_id, key, note? }     → إقرار يدويّ (smtp · magic_tpl · rate_limit · redirect) يُحفظ في miaar_settings
 *  POST { action:'unmark', program_id, key }
 *  POST { action:'test_auth_mail', program_id }       → اختبار فعليّ: رابط دخول إلى عنوان الفحص (preflight@<نطاق الموقع>) عبر SMTP المضبوط في Supabase.
 *       بلا SMTP مخصّص يرفض Supabase العناوين من خارج الفريق أو يُقيّدها 3–4/ساعة → يظهر الفشل هنا لا صباح الانطلاق.
 *  الصلاحيّة: Bearer لمستخدم إداريّ (ADMIN / SUPER_ADMIN / PLATFORM_ADMIN / PROGRAM_MANAGER).
 */
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { readJson, crossSiteBrowserWrite } from '../../../../lib/shield/body';
import { assessPreflight, MANUAL_KEYS, programLang } from '../../../../lib/preflight/model';
import type { PfInput, PfMark } from '../../../../lib/preflight/model';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER'];
const bad = (m: string, s = 400) => NextResponse.json({ success: false, error: m }, { status: s });
const UUID = /^[0-9a-f-]{36}$/i;
const marksKey = (pid: string) => `preflight:${pid}`;
const TEST_KEY = (pid: string) => `preflight_mail:${pid}`;

function serviceDb() { const U = process.env.NEXT_PUBLIC_SUPABASE_URL, S = process.env.SUPABASE_SERVICE_ROLE_KEY; return U && S ? createClient(U, S, { auth: { persistSession: false, autoRefreshToken: false } }) : null; }
async function who(req: Request): Promise<{ ok: true; email: string } | { ok: false; res: NextResponse }> {
  const U = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; if (!U || !ANON) return { ok: false, res: bad('إعدادات الخادم غير مكتملة', 500) };
  const auth = req.headers.get('authorization') || ''; const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''; if (!token) return { ok: false, res: bad('يرجى تسجيل الدخول أولاً', 401) };
  const uc = createClient(U, ANON, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: u, error } = await uc.auth.getUser(token); if (error || !u?.user) return { ok: false, res: bad('جلسة المستخدم غير صالحة', 401) };
  const { data: prof } = await uc.from('profiles').select('role').eq('id', u.user.id).single(); if (!ALLOWED.includes(String((prof as any)?.role || '').toUpperCase())) return { ok: false, res: bad('غير مصرح', 403) };
  return { ok: true, email: String(u.user.email || '') };
}
const safe = async <T,>(q: PromiseLike<{ data: T | null; error: any }>, fb: T): Promise<T> => { try { const { data, error } = await q; return error || data == null ? fb : data; } catch { return fb; } };
const siteOf = (req: Request) => { const h = req.headers.get('x-forwarded-host') || req.headers.get('host') || ''; return process.env.NEXT_PUBLIC_SITE_URL || (h ? `https://${h}` : 'https://athar-portal.com'); };

async function collect(db: any, pid: string, site: string): Promise<PfInput | null> {
  const program = await safe<any>(db.from('programs').select('id,name_ar,start_date,end_date,status,cefr_level,location_ar').eq('id', pid).maybeSingle(), null);
  if (!program) return null;
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const [enrollments, classrooms, invites, cfg, clockEvents, lastDone, links, sessions, mailRows, marksRow, testRow] = await Promise.all([
    safe<any[]>(db.from('portal_enrollments').select('email,status,placement_level,classroom_id').eq('program_id', pid).limit(2000), []),
    safe<any[]>(db.from('classrooms').select('id,program_id,trainer_id,code').eq('program_id', pid), []),
    safe<any[]>(db.from('placement_invites').select('id,code,kind,label_ar,lang,program_id,expires_at,status').eq('program_id', pid).limit(50), []),  /* P100-A5 إصلاح: العمود status لا closed_at (كان الاستعلام يفشل صامتًا → «لا دعوة مرتبطة») */
    safe<any>(db.from('program_clock_config').select('enabled').eq('id', 1).maybeSingle(), null),
    safe<any[]>(db.from('program_clock_events').select('kind,due_date,status,done_at,result').eq('program_id', pid), []),
    safe<any[]>(db.from('program_clock_events').select('done_at').eq('status', 'done').order('done_at', { ascending: false }).limit(1), []),
    safe<any[]>(db.from('evaluation_links').select('kind,code,opens_at,closes_at,active,lang,classroom_id').eq('program_id', pid), []),
    safe<any[]>(db.from('attendance_sessions').select('session_date,status').eq('program_id', pid).limit(500), []),
    safe<any[]>(db.from('portal_message_log').select('status,created_at').eq('channel', 'email').gte('created_at', since).limit(5000), []),
    safe<any>(db.from('miaar_settings').select('value').eq('key', marksKey(pid)).maybeSingle(), null),
    safe<any>(db.from('miaar_settings').select('value').eq('key', TEST_KEY(pid)).maybeSingle(), null),
  ]);
  const inviteIds = (invites || []).map((i: any) => i.id);  /* الدعوات المغلقة تبقى في الحساب — نتائجها قائمة */
  const recipients = inviteIds.length ? await safe<any[]>(db.from('placement_invite_recipients').select('invite_id,email,mailed_at,opened_at,started_at,report_id').in('invite_id', inviteIds).limit(2000), []) : [];
  /* P100-A3 في الفحص أيضًا: «أنهى» بالبريد لا بالرمز — التقارير والجلسات بالبريد تُكمل report_id/started_at المفقودين (التذكير كان يجدّد الرمز) */
  if (inviteIds.length) {
    const [reps, sess] = await Promise.all([
      safe<any[]>(db.from('placement_reports').select('id,invite_id,candidate_email,integrity_status').in('invite_id', inviteIds).limit(2000), []),
      safe<any[]>(db.from('placement_secure_sessions').select('invite_id,candidate').in('invite_id', inviteIds).limit(2000), []),
    ]);
    const key = (inv: string, e: string) => `${inv}|${String(e || '').toLowerCase()}`;
    const repBy = new Map<string, any>(); for (const r of reps || []) { const k = key(r.invite_id, r.candidate_email); if (!repBy.has(k)) repBy.set(k, r); }
    const sessBy = new Set((sess || []).map((x: any) => key(x.invite_id, x.candidate?.email)));
    for (const r of recipients as any[]) { const k = key(r.invite_id, r.email); const rep = repBy.get(k); if (!r.report_id && rep) r.report_id = rep.id; if (rep) r.invalid = rep.integrity_status === 'invalid'; if (!r.started_at && (rep || sessBy.has(k))) r.started_at = 'by-email'; if (!r.opened_at && r.started_at) r.opened_at = r.started_at; }
  }
  const sentOk = (mailRows || []).filter((m: any) => ['sent', 'delivered', 'read', 'done'].includes(String(m.status)));
  const lastOk = sentOk.map((m: any) => String(m.created_at)).sort().pop() || null;
  return {
    program, enrollments, classrooms, invites: (invites || []).map((i: any) => ({ ...i, closed_at: i.status === 'closed' ? 'closed' : null })), recipients,
    clockEnabled: cfg ? cfg.enabled !== false : false, clockEvents, clockLastRunAt: lastDone?.[0]?.done_at || null,
    links, sessions,
    mail: { total7d: (mailRows || []).length, failed7d: (mailRows || []).filter((m: any) => m.status === 'failed').length, lastOkAt: lastOk },
    env: { resend: !!process.env.RESEND_API_KEY, cron: !!process.env.CRON_SECRET, service: !!process.env.SUPABASE_SERVICE_ROLE_KEY },
    marks: (marksRow?.value || {}) as Record<string, PfMark>,
    authMailTest: testRow?.value || null,
    lang: programLang(program),
  } as PfInput;
}

export async function GET(req: Request) {
  const w = await who(req); if (!w.ok) return w.res;
  const db = serviceDb(); if (!db) return bad('SUPABASE_SERVICE_ROLE_KEY مطلوب', 500);
  const url = new URL(req.url); const pid = String(url.searchParams.get('program') || ''); if (!UUID.test(pid)) return bad('program مطلوب');
  const input = await collect(db, pid, siteOf(req)); if (!input) return bad('البرنامج غير موجود', 404);
  const r = assessPreflight(input);
  return NextResponse.json({ success: true, program: input.program, lang: input.lang, ...r, counts: { approved: input.enrollments.filter((e) => e.status === 'approved').length, recipients: input.recipients.length } });
}

export async function POST(req: Request) {
  const w = await who(req); if (!w.ok) return w.res;
  if (crossSiteBrowserWrite(req)) return bad('طلب عبر المواقع مرفوض', 403);
  const db = serviceDb(); if (!db) return bad('SUPABASE_SERVICE_ROLE_KEY مطلوب', 500);
  const rj = await readJson(req, { maxBytes: 8 * 1024 }); if (!rj.ok) return bad(rj.error, rj.status); const b = rj.body || {};
  const pid = String(b.program_id || ''); if (!UUID.test(pid)) return bad('program_id مطلوب'); const action = String(b.action || '');
  if (action === 'mark' || action === 'unmark') {
    const key = String(b.key || ''); if (!(MANUAL_KEYS as readonly string[]).includes(key)) return bad('key غير معروف');
    const row = await safe<any>(db.from('miaar_settings').select('value').eq('key', marksKey(pid)).maybeSingle(), null); const marks = { ...(row?.value || {}) } as Record<string, PfMark>;
    if (action === 'mark') marks[key] = { at: new Date().toISOString(), by: w.email, note: String(b.note || '').slice(0, 200) || undefined }; else delete marks[key];
    const { error } = await db.from('miaar_settings').upsert({ key: marksKey(pid), value: marks, updated_at: new Date().toISOString(), updated_by: w.email }, { onConflict: 'key' }); if (error) return bad(error.message, 500);
    return NextResponse.json({ success: true, marks });
  }
  if (action === 'test_auth_mail') {
    /* عنوان الفحص: preflight@<نطاق الموقع> — مستخدم Auth مخصّص يُنشأ مرّة واحدة؛ shouldCreateUser=false حتى لا يُنشئ الاختبار حسابات */
    const site = siteOf(req); const host = new URL(site).hostname.replace(/^www\./, ''); const email = `preflight@${host}`;
    let detail = ''; let ok = false;
    try {
      const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 }); const exists = (list?.users || []).some((u: any) => String(u.email || '').toLowerCase() === email);
      if (!exists) { const { error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { role: 'preflight' } }); if (error) throw error; }
      const U = process.env.NEXT_PUBLIC_SUPABASE_URL!, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!; const anon = createClient(U, ANON, { auth: { persistSession: false } });
      const t0 = Date.now(); const { error } = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${site}/france` } });
      if (error) { detail = `رفض Supabase الإرسال: ${error.message}` + (/not authorized|rate|limit/i.test(error.message) ? ' — المرجّح: SMTP الافتراضيّ (حدّ 3–4/ساعة، أعضاء الفريق فقط)' : ''); }
      else { ok = true; detail = `قَبِل Supabase الإرسال إلى ${email} خلال ${Date.now() - t0} ms — تحقّق من وصول الرسالة بالقالب الجديد في صندوق ${email}`; }
    } catch (e: any) { detail = `تعذّر الاختبار: ${String(e?.message || e).slice(0, 200)}`; }
    const value = { at: new Date().toISOString(), ok, detail, by: w.email };
    await safe(db.from('miaar_settings').upsert({ key: TEST_KEY(pid), value, updated_at: value.at, updated_by: w.email }, { onConflict: 'key' }), null);
    return NextResponse.json({ success: true, test: value });
  }
  return bad('action غير معروف');
}
