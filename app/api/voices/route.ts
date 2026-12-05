// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * /api/voices — P85 «أصوات عن أَثَر»
 *  GET  ?public=1                 عام: المقتطفات المعتمدة فقط (لا شيء قبل K=5؛ العدد الإجمالي بعد K؛ لا معرّف ولا بريد)
 *  GET  ?mine=1                   (مسجّل) آراؤه هو فقط
 *  GET  ?queue=1                  (الطاقم) الآراء بانتظار الاعتماد
 *  POST {kind, about, body, consent_name, display_name, consent_publish, media_id}   (مسجّل) إرسال رأي
 *  POST {action:'save_draft', id?, ...}   (مسجّل) حفظ مسودة خاصة (لا تُحتسب في الحد ولا تظهر للطاقم)
 *  POST {action:'send_draft', id, ...}    (مسجّل) إرسال مسودته للمراجعة
 *  POST {action:'approve', id}    (الطاقم) اعتماد — يتطلب موافقة الكاتب على النشر
 *  POST {action:'reject', id, reason?}   (الطاقم) رفض مع سبب اختياري
 * لا ذكاء اصطناعي يكتب أو يعدّل أو يعتمد. كل قرار نشر بشري.
 */
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { validateVoice, publicQuotes, overDailyLimit, startOfRiyadhDayMs, cleanText, KIND_AR, ABOUT_AR, VOICE_K, VOICE_REASON_MAX, type VoiceRow } from '../../../lib/voices/voices';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const STAFF = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER', 'QUALITY_ANALYST'];
const NO_STORE = { 'Cache-Control': 'no-store' };
const ID = /^[0-9a-f-]{20,40}$/i;

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });
const svc = () => {
  const U = process.env.NEXT_PUBLIC_SUPABASE_URL; const S = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return U && S ? createClient(U, S, { auth: { persistSession: false } }) : null;
};

type Me = { id: string; name: string; staff: boolean };

/** يتحقق من توكن الجلسة، ثم يقرأ الدور من الملف الشخصي. */
async function who(req: Request, db: any): Promise<Me | null> {
  const U = process.env.NEXT_PUBLIC_SUPABASE_URL; const A = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || !U || !A) return null;
  const userDb = createClient(U, A, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data } = await userDb.auth.getUser(token);
  if (!data?.user) return null;
  const { data: prof } = await db.from('profiles').select('full_name,role').eq('id', data.user.id).maybeSingle();
  const role = String((prof as any)?.role || '').toUpperCase();
  return {
    id: data.user.id,
    name: String((prof as any)?.full_name || data.user.user_metadata?.full_name || '').trim(),
    staff: STAFF.includes(role),
  };
}

/** يعيد الصف دون معرّف المستخدم ولا بريده (للطاقم يُعاد الاسم الذي اختاره الكاتب فقط). */
function shape(r: any) {
  return {
    id: r.id, kind_ar: KIND_AR[r.kind as keyof typeof KIND_AR] || '', about_ar: ABOUT_AR[r.about as keyof typeof ABOUT_AR] || '',
    body: r.body, consent_name: !!r.consent_name, display_name: r.display_name || null,
    consent_publish: !!r.consent_publish, media_id: r.media_id || null,
    status: r.status, created_at: r.created_at,
  };
}

export async function GET(req: Request) {
  const db = svc();
  if (!db) return bad('إعدادات الخادم غير مكتملة', 500);
  const sp = new URL(req.url).searchParams;

  if (sp.get('public')) {
    const { data, error } = await db.from('portal_voices')
      .select('id,kind,about,body,consent_name,display_name,consent_publish,status,created_at')
      .eq('status', 'approved').eq('consent_publish', true).order('created_at', { ascending: false }).limit(200);
    if (error) return bad('تعذّر تحميل الآراء', 500);
    const out = publicQuotes((data || []) as VoiceRow[], VOICE_K);
    return NextResponse.json({ success: true, ready: out.ready, total: out.total, quotes: out.quotes }, { headers: NO_STORE });
  }

  const me = await who(req, db);
  if (!me) return bad('يلزم تسجيل الدخول', 401);

  if (sp.get('mine')) {
    const { data, error } = await db.from('portal_voices').select('*').eq('user_id', me.id).order('created_at', { ascending: false }).limit(50);
    if (error) return bad('تعذّر تحميل آرائك', 500);
    return NextResponse.json({ success: true, voices: (data || []).map(shape) }, { headers: NO_STORE });
  }

  if (sp.get('queue')) {
    if (!me.staff) return bad('غير مصرّح', 403);
    // queue=all: الإدارة تقرأ الكل (كل الحالات)، queue=1: الطابور المعلّق فقط
    const all = sp.get('queue') === 'all';
    const base = db.from('portal_voices').select('*');
    const { data, error } = all
      ? await base.neq('status', 'draft').order('created_at', { ascending: false }).limit(200)
      : await base.eq('status', 'pending').order('created_at', { ascending: true }).limit(100);
    if (error) return bad('تعذّر تحميل الطابور', 500);
    return NextResponse.json({ success: true, voices: (data || []).map(shape) }, { headers: NO_STORE });
  }

  return bad('طلب غير معروف');
}

/** من يحق له الكتابة: من سجّل على أَثَر وأخذ خدمة، أي:
 *  - متدرّب بتسجيل معتمد في برنامج، أو
 *  - جهة/شركة لها طلب خدمة أو استشارة مقبول أو قيد التنفيذ أو مكتمل، أو
 *  - مدرّب بدور فعّال. */
async function canWrite(db: any, uid: string): Promise<boolean> {
  const { data: en } = await db.from('portal_enrollments').select('id').eq('user_id', uid).eq('status', 'approved').limit(1);
  if (en && en.length) return true;
  const { data: sv } = await db.from('portal_consulting_requests').select('id').eq('user_id', uid)
    .in('status', ['accepted', 'in_progress', 'completed', 'closed']).limit(1);
  if (sv && sv.length) return true;
  const nowIso = new Date().toISOString();
  const { data: gr } = await db.from('portal_role_grants').select('id').eq('user_id', uid).eq('role_code', 'TRAINER')
    .is('revoked_at', null).or(`expires_at.is.null,expires_at.gt.${nowIso}`).limit(1);
  if (gr && gr.length) return true;
  const { data: prof } = await db.from('profiles').select('role').eq('id', uid).maybeSingle();
  if (prof && String(prof.role || '').toUpperCase() === 'TRAINER') return true;
  return false;
}

export async function POST(req: Request) {
  const db = svc();
  if (!db) return bad('إعدادات الخادم غير مكتملة', 500);
  const me = await who(req, db);
  if (!me) return bad('يلزم تسجيل الدخول', 401);

  let payload: any;
  try { payload = await req.json(); } catch { return bad('طلب غير صالح'); }

  // ---- قرار الطاقم
  if (payload?.action === 'approve' || payload?.action === 'reject') {
    if (!me.staff) return bad('غير مصرّح', 403);
    const id = String(payload.id || '');
    if (!ID.test(id)) return bad('معرّف غير صالح');
    const { data: row } = await db.from('portal_voices').select('id,status,consent_publish,user_id').eq('id', id).maybeSingle();
    if (!row) return bad('الرأي غير موجود', 404);
    if (row.status !== 'pending') return bad('تم البتّ في هذا الرأي من قبل');
    if (payload.action === 'approve') {
      if (row.consent_publish !== true) return bad('لا يمكن النشر دون موافقة الكاتب. يبقى الرأي للإدارة فقط.');
      const { error } = await db.from('portal_voices').update({
        status: 'approved', reviewed_by: me.id, reviewed_at: new Date().toISOString(), reject_reason: null,
      }).eq('id', id).eq('status', 'pending');
      if (error) return bad('تعذّر الاعتماد', 500);
      return NextResponse.json({ success: true, status: 'approved' }, { headers: NO_STORE });
    }
    const reason = cleanText(payload.reason).slice(0, VOICE_REASON_MAX) || null;
    const { error } = await db.from('portal_voices').update({
      status: 'rejected', reviewed_by: me.id, reviewed_at: new Date().toISOString(), reject_reason: reason,
    }).eq('id', id).eq('status', 'pending');
    if (error) return bad('تعذّر الرفض', 500);
    return NextResponse.json({ success: true, status: 'rejected' }, { headers: NO_STORE });
  }

  // ---- إرسال رأي جديد
  if (!(await canWrite(db, me.id))) return bad('هذه المساحة لمن سجّل على أَثَر وأخذ خدمة، من متدرّبين ومدرّبين وجهات.', 403);
  const v = validateVoice(payload);
  if (!v.ok) return bad(v.error);

  // المرفق يجب أن يكون موجوداً ومملوكاً للكاتب نفسه
  if (v.value.media_id) {
    const { data: med } = await db.from('portal_media').select('id').eq('id', v.value.media_id).eq('user_id', me.id).maybeSingle();
    if (!med) return bad('المرفق غير موجود أو لا يخصّك.');
  }

  const action = payload?.action;
  const draftId = typeof payload?.id === 'string' && ID.test(payload.id) ? payload.id : null;
  if ((action === 'send_draft') && !draftId) return bad('معرّف المسودة غير صالح');

  // ---- حفظ مسودة: خاصة، لا تُحتسب في الحد اليومي
  if (action === 'save_draft') {
    if (draftId) {
      const { data, error } = await db.from('portal_voices').update({ ...v.value })
        .eq('id', draftId).eq('user_id', me.id).eq('status', 'draft').select('id,status,created_at').maybeSingle();
      if (error || !data) return bad('تعذّر حفظ المسودة', 500);
      return NextResponse.json({ success: true, id: data.id, status: data.status }, { headers: NO_STORE });
    }
    const { data, error } = await db.from('portal_voices').insert({ user_id: me.id, ...v.value, status: 'draft' })
      .select('id,status,created_at').single();
    if (error || !data) return bad('تعذّر حفظ المسودة', 500);
    return NextResponse.json({ success: true, id: data.id, status: data.status }, { headers: NO_STORE });
  }

  // ---- إرسال للمراجعة (رأي جديد أو مسودة): يُحتسب في الحد اليومي بالتقويم
  const since = new Date(startOfRiyadhDayMs(Date.now())).toISOString();
  const { count } = await db.from('portal_voices').select('id', { count: 'exact', head: true })
    .eq('user_id', me.id).neq('status', 'draft').gte('created_at', since);
  if (overDailyLimit(count || 0)) return bad('وصلت الحدّ اليومي للآراء. شكرًا لك، حاول غدًا.', 429);

  if (action === 'send_draft') {
    // created_at يُحدَّث عند الإرسال، حتى لا تتجاوز المسودات القديمة الحد
    const { data, error } = await db.from('portal_voices')
      .update({ ...v.value, status: 'pending', created_at: new Date().toISOString() })
      .eq('id', draftId!).eq('user_id', me.id).eq('status', 'draft').select('id,status,created_at').maybeSingle();
    if (error || !data) return bad('تعذّر إرسال المسودة', 500);
    return NextResponse.json({ success: true, id: data.id, status: data.status }, { headers: NO_STORE });
  }

  const { data, error } = await db.from('portal_voices').insert({
    user_id: me.id, ...v.value, status: 'pending',
  }).select('id,status,created_at').single();
  if (error || !data) return bad('تعذّر حفظ الرأي', 500);
  return NextResponse.json({ success: true, id: data.id, status: data.status }, { headers: NO_STORE });
}
