// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * P86-أ — /api/service-survey «استبانة نهاية الخدمة»
 *  GET ?token=<رمز>                  → حالة الدعوة (الخدمة · اللغة · منتهية · أُجيبت) بلا أي بيانات شخصية
 *  GET ?summary=1                    → عامّ: n ومتوسط الرضا بعد 5، ونسبة التوصية بعد 30 (لا شيء أقل)
 *  GET ?report=1 (طاقم)              → مجاميع لكل خدمة وكل سؤال مع علامة «دون الحد»؛ لا إجابات فردية
 *  POST { action:'invite', service, ref_id?, email?, lang?, days? } (طاقم) → دعوة جديدة؛ يُعاد الرابط مرّة واحدة
 *  POST { token, answers, lang? }    → إرسال الإجابة (مرّة واحدة لكل دعوة)
 * الرمز يُخزَّن مُجزّأً (SHA-256) فقط. الاستبانة تُرسل يدويًا من بريد أَثَر، ولا يرسل النظام شيئًا.
 */
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createHash, randomBytes } from 'node:crypto';
import { rateLimit, ipOf, tooMany } from '../../../lib/shield/ratelimit';
import { normEmail } from '../../../lib/portal/roles';
import {
  SURVEY_SERVICES, SURVEY_TTL_DAYS, cleanLang, validateAnswers, summarize, publicView, staffView, isExpired, inviteExpiry,
  type SurveyService,
} from '../../../lib/survey/service-survey';

export const runtime = 'nodejs'; export const dynamic = 'force-dynamic'; export const maxDuration = 15;
const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const NO = { 'Cache-Control': 'private, no-store' };
const STAFF = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER', 'QUALITY_ANALYST'];
const WRITERS = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER'];
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

async function ctx(req: Request) {
  const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL; const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!URL_ || !ANON || !SVC) return { error: bad('server_not_configured', 500) };
  const db = createClient(URL_, SVC, { auth: { persistSession: false } });
  const auth = req.headers.get('authorization') || ''; const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (token) {
    const userDb = createClient(URL_, ANON, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
    const { data } = await userDb.auth.getUser(token);
    if (data?.user?.id) {
      const { data: prof } = await db.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
      return { db, userId: data.user.id, role: String((prof as any)?.role || '').toUpperCase() };
    }
  }
  return { db, userId: null as string | null, role: '' };
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  const c = await ctx(req); if ('error' in c) return c.error;

  if (u.searchParams.get('summary') === '1') {
    const { data } = await c.db.from('service_survey_responses').select('q1,q2,q3,q4,q5,q6,q7');
    return NextResponse.json({ ok: true, ...publicView(summarize((data || []) as any[])) }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900' } });
  }

  if (u.searchParams.get('report') === '1') {
    if (!STAFF.includes(c.role)) return bad('forbidden', 403);
    const [inv, res] = await Promise.all([
      c.db.from('service_survey_invites').select('id, service, answered_at, expires_at'),
      c.db.from('service_survey_responses').select('service, q1,q2,q3,q4,q5,q6,q7'),
    ]);
    const invites = (inv.data || []) as any[]; const responses = (res.data || []) as any[];
    const now = Date.now();
    const per = Object.fromEntries(SURVEY_SERVICES.map((s) => [s, {
      invites: invites.filter((i) => i.service === s).length,
      answered: responses.filter((r) => r.service === s).length,
      open: invites.filter((i) => i.service === s && !i.answered_at && !isExpired(i.expires_at, now)).length,
      expired: invites.filter((i) => i.service === s && !i.answered_at && isExpired(i.expires_at, now)).length,
      ...staffView(summarize(responses.filter((r) => r.service === s))),
    }]));
    return NextResponse.json({ ok: true, all: staffView(summarize(responses)), services: per, total_invites: invites.length, total_answered: responses.length }, { headers: NO });
  }

  const token = String(u.searchParams.get('token') || '').trim();
  if (token) {
    if (token.length < 20 || token.length > 120) return bad('invalid', 404);
    const { data: inv } = await c.db.from('service_survey_invites').select('id, service, lang, expires_at, answered_at').eq('token_hash', sha(token)).maybeSingle();
    if (!inv) return bad('invalid', 404);
    const row = inv as any;
    return NextResponse.json({
      ok: true, service: row.service, lang: cleanLang(row.lang), expires_at: row.expires_at,
      expired: isExpired(row.expires_at), answered: Boolean(row.answered_at),
    }, { headers: NO });
  }

  return bad('unknown_query');
}

export async function POST(req: Request) {
  let b: any; try { b = await req.json(); } catch { return bad('invalid_json'); }
  const c = await ctx(req); if ('error' in c) return c.error;

  // ── دعوة جديدة (طاقم فقط) ──
  if (b?.action === 'invite') {
    if (!WRITERS.includes(c.role)) return bad('forbidden', 403);
    const service = String(b?.service || '') as SurveyService;
    if (!SURVEY_SERVICES.includes(service)) return bad('bad_service');
    const ref_id = String(b?.ref_id || '').replace(/[^A-Za-z0-9_:-]/g, '').slice(0, 64);
    const email = b?.email ? normEmail(String(b.email)) : '';
    if (b?.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('bad_email');
    let user_id: string | null = null;
    if (email) {
      const { data: p } = await c.db.from('profiles').select('id').eq('email', email).maybeSingle();
      user_id = (p as any)?.id || null;
    }
    const days = Number.isFinite(Number(b?.days)) ? Number(b.days) : SURVEY_TTL_DAYS;
    const token = randomBytes(24).toString('base64url');
    const expires_at = inviteExpiry(days);
    const { error } = await c.db.from('service_survey_invites').insert({
      token_hash: sha(token), service, ref_id, user_id, email: email || null,
      lang: cleanLang(b?.lang), created_by: c.userId, expires_at,
    });
    if (error) return bad(error.message, 500);
    return NextResponse.json({ ok: true, url: `/survey/service/${token}`, expires_at, linked_account: Boolean(user_id) }, { headers: NO });
  }

  // ── إرسال الإجابة ──
  const rl = await rateLimit(c.db, `svsurvey:${ipOf(req)}`, 3600, 60);
  if (!rl.allowed) return tooMany(rl, 'محاولات كثيرة');
  const token = String(b?.token || '').trim();
  if (token.length < 20 || token.length > 120) return bad('invalid', 404);
  const v = validateAnswers(b?.answers);
  if (!v.ok) return bad(v.error);
  const { data: inv } = await c.db.from('service_survey_invites').select('id, service, lang, expires_at, answered_at, user_id').eq('token_hash', sha(token)).maybeSingle();
  if (!inv) return bad('invalid', 404);
  const row = inv as any;
  if (isExpired(row.expires_at)) return bad('expired', 410);
  if (row.answered_at) return bad('answered', 409);
  const lang = cleanLang(b?.lang, cleanLang(row.lang));
  const { error } = await c.db.from('service_survey_responses').insert({ invite_id: row.id, user_id: row.user_id || null, service: row.service, lang, ...v.value });
  if (error) return bad(error.code === '23505' ? 'answered' : error.message, error.code === '23505' ? 409 : 500);
  await c.db.from('service_survey_invites').update({ answered_at: new Date().toISOString() }).eq('id', row.id);
  return NextResponse.json({ ok: true }, { headers: NO });
}
