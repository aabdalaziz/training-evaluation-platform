// P86-F — اختبار المساحة الحرة (عام، بلا تسجيل، بلا حفظ لأي أداء)
//  GET  ?slug=<الرابط>                  → الأسئلة والخيارات فقط (بلا إجابات). غير المنشور أو بلا اختبار = 404.
//  POST { slug, answers:[0-2,0-2,0-2] } → الإجابات الصحيحة والشرح وعدد الإجابات الصحيحة.
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { publicQuiz, gradeQuiz } from '../../../../../lib/free/quiz';
import { isSlug } from '../../../../../lib/free/content';

export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';
const NO = { 'Cache-Control': 'private, no-store' };
const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status, headers: NO });

async function loadQuiz(slug: string) {
  const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL; const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!URL_ || !SVC) return { error: 'server_not_configured' as const };
  const db = createClient(URL_, SVC, { auth: { persistSession: false } });
  const { data } = await db.from('free_content_items').select('quiz_data, status').eq('slug', slug).eq('status', 'published').maybeSingle();
  const row = data as any;
  if (!row || !row.quiz_data) return { missing: true as const };
  return { quiz: row.quiz_data };
}

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get('slug') || '';
  if (!isSlug(slug)) return bad('not_found', 404);
  const r = await loadQuiz(slug);
  if ('error' in r) return bad(r.error, 500);
  const pub = 'missing' in r ? null : publicQuiz(r.quiz);
  if (!pub) return bad('not_found', 404);
  return NextResponse.json({ ok: true, questions: pub.questions }, { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' } });
}

export async function POST(req: Request) {
  let b: any; try { b = await req.json(); } catch { return bad('invalid_json'); }
  const slug = String(b?.slug || '');
  if (!isSlug(slug)) return bad('not_found', 404);
  const r = await loadQuiz(slug);
  if ('error' in r) return bad(r.error, 500);
  if ('missing' in r) return bad('not_found', 404);
  const g = gradeQuiz(r.quiz, b?.answers);
  if (!g.ok) return bad(g.error, g.error === 'no_quiz' ? 404 : 422);
  return NextResponse.json({ ok: true, score: g.score, total: g.results.length, results: g.results }, { headers: NO });
}
