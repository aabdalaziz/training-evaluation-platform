/**
 * P86-ب — /api/free «المساحة الحرة» (مقال الأسبوع)
 *  GET ?list=1                     → عامّ: المقالات المنشورة (بلا معرّفات)
 *  GET ?slug=<الرابط>              → عامّ: مقال منشور واحد، وغير المنشور = 404
 *  GET ?staff=1 (طاقم)              → كل المقالات بحالاتها، مع علامة «أنا الكاتب»
 *  POST (طاقم) { action:'create'|'update'|'submit'|'return'|'approve'|'archive', id?, title?, body?, rights?, source?, note? }
 * الكتابة والاعتماد عبر المسار نفسه، وكل انتقال يمرّ بـ transition() ثم يُحدَّث بشرط الحالة الحالية (لا سباق).
 */
import { NextResponse } from 'next/server';
import { buildCardSvg, quoteFrom } from '../../../lib/free/card';
import { audioPublic, approveAudioTransition, AI_DISCLOSURE, AUDIO_LANGS, type AudioLang } from '../../../lib/free/audio';
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { normEmail } from '../../../lib/portal/roles';
import {
  transition, validateArticle, publicArticle, makeSlug, isSlug, validateTranslation, translateTransition, approveTranslationTransition,
  isTrLang, trFields, type Action, type FreeStatus, type TrLang, type PublicLang, type TrStatus,
} from '../../../lib/free/content';
import { validateLesson, publicLesson } from '../../../lib/free/lesson';
import { validateBook, publicBook } from '../../../lib/free/book';
import { validateQuiz } from '../../../lib/free/quiz';

export const runtime = 'nodejs'; export const dynamic = 'force-dynamic'; export const maxDuration = 15;
const bad = (error: string, status = 400, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });
const NO = { 'Cache-Control': 'private, no-store' };
const STAFF = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER', 'QUALITY_ANALYST'];
const WRITERS = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER'];
const ACTIONS = ['create', 'update', 'submit', 'return', 'approve', 'archive', 'translate', 'approve_translation', 'approve_audio'] as const;
type AnyAction = typeof ACTIONS[number];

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
      return { db, userId: data.user.id, email: normEmail(data.user.email || ''), role: String((prof as any)?.role || '').toUpperCase() };
    }
  }
  return { db, userId: null as string | null, email: '', role: '' };
}

const COLS = 'id, kind, slug, title_ar, body_ar, rights, source_ar, goal_ar, practice_ar, book_data, status, author_id, reviewer_id, return_note, published_at, created_at, updated_at, '
  + 'title_en, body_en, source_en, tr_en_status, tr_en_translator_id, tr_en_reviewer_id, '
  + 'title_fr, body_fr, source_fr, tr_fr_status, tr_fr_translator_id, tr_fr_reviewer_id, '
  + 'audio_ar_status, audio_ar_reviewer_id, audio_en_status, audio_en_reviewer_id, audio_fr_status, audio_fr_reviewer_id, quiz_data';

/* P86-F: الاختبار اختياري. غير مُرسَل = لا تغيير، null = حذف، وغير ذلك يُتحقق منه */
function quizInput(b: any): { ok: true; value: any } | { ok: false; errors: string[] } {
  if (b?.quiz === undefined) return { ok: true, value: undefined };
  if (b.quiz === null) return { ok: true, value: null };
  const v = validateQuiz(b.quiz);
  return v.ok ? { ok: true, value: v.value } : { ok: false, errors: v.errors };
}
const langOf = (u: URL): PublicLang => { const l = u.searchParams.get('lang') || 'ar'; return l === 'ar' || isTrLang(l) ? (l as PublicLang) : 'ar'; };

export async function GET(req: Request) {
  const u = new URL(req.url);
  const c = await ctx(req); if ('error' in c) return c.error;

  if (u.searchParams.get('list') === '1') {
    const wantKind = u.searchParams.get('kind');
    const listKind = wantKind === 'lesson' || wantKind === 'book' ? wantKind : 'article';
    const { data } = await c.db.from('free_content_items').select(COLS).eq('kind', listKind).eq('status', 'published').order('published_at', { ascending: false }).limit(50);
    const LIST_CACHE = { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' } };
    if (listKind === 'lesson') {
      const items = ((data || []) as any[]).map((r) => publicLesson(r)).filter(Boolean);
      return NextResponse.json({ ok: true, kind: 'lesson', items }, LIST_CACHE);
    }
    if (listKind === 'book') {
      const items = ((data || []) as any[]).map((r) => publicBook(r)).filter(Boolean);
      return NextResponse.json({ ok: true, kind: 'book', items }, LIST_CACHE);
    }
    const lang = langOf(u);
    return NextResponse.json({ ok: true, items: ((data || []) as any[]).map((r) => publicArticle(r, lang)) }, LIST_CACHE);
  }

  const slug = String(u.searchParams.get('slug') || '');
  if (slug) {
    if (!isSlug(slug)) return bad('not_found', 404);
    const { data } = await c.db.from('free_content_items').select(COLS).eq('slug', slug).eq('status', 'published').maybeSingle();
    if (!data) return bad('not_found', 404);
    const r = data as any;
    if (r.kind === 'lesson') {
      /* P86-د: الدرس له عرض مستقل؛ لا بطاقة مشاركة في v1 */
      if (u.searchParams.get('card') === '1') return bad('not_found', 404);
      const lesson = publicLesson(r);
      if (!lesson) return bad('not_found', 404);
      return NextResponse.json({ ok: true, item: { ...lesson, kind: 'lesson' } }, { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' } });
    }
    if (r.kind === 'book') {
      if (u.searchParams.get('card') === '1') return bad('not_found', 404);
      const book = publicBook(r);
      if (!book) return bad('not_found', 404);
      return NextResponse.json({ ok: true, item: { ...book, kind: 'book' } }, { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' } });
    }
    const lang = langOf(u);
    if (u.searchParams.get('card') === '1') {
      const svg = buildCardSvg({ title: publicArticle(r, lang).title, quote: quoteFrom(publicArticle(r, lang).body.join(' ')), url: `athar-portal.com/free/${r.slug}`, lang: (lang as 'ar' | 'en' | 'fr') });
      return new NextResponse(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
    }
    const item = publicArticle(r, lang);
    const audio_langs = (['ar', 'en', 'fr'] as const).filter((L) => audioPublic({ status: r.status }, r[`audio_${L}_status`], L, L === 'ar' ? 'ar' : r[`tr_${L}_status`]));
    return NextResponse.json({ ok: true, item: { ...item, audio_langs, disclosure: AI_DISCLOSURE[item.served_lang] } }, { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' } });
  }

  if (u.searchParams.get('staff') === '1') {
    if (!STAFF.includes(c.role)) return bad('forbidden', 403);
    const { data } = await c.db.from('free_content_items').select(COLS).order('updated_at', { ascending: false }).limit(200);
    const items = ((data || []) as any[]).map((r) => ({
      id: r.id, slug: r.slug, kind: r.kind || 'article', goal: r.goal_ar || null, practice: r.practice_ar || null, book: r.book_data || null, quiz: r.quiz_data || null,
      title: r.title_ar, body: r.body_ar, rights: r.rights, source: r.source_ar, status: r.status as FreeStatus,
      return_note: r.return_note, published_at: r.published_at, updated_at: r.updated_at,
      translations: {
        en: { title: r.title_en, body: r.body_en, source: r.source_en, status: r.tr_en_status as TrStatus, mine: Boolean(c.userId && r.tr_en_translator_id === c.userId), reviewed_by_me: Boolean(c.userId && r.tr_en_reviewer_id === c.userId) },
        fr: { title: r.title_fr, body: r.body_fr, source: r.source_fr, status: r.tr_fr_status as TrStatus, mine: Boolean(c.userId && r.tr_fr_translator_id === c.userId), reviewed_by_me: Boolean(c.userId && r.tr_fr_reviewer_id === c.userId) },
      },
      audio: (['ar', 'en', 'fr'] as const).reduce((acc: any, L) => {
        acc[L] = { status: r[`audio_${L}_status`], approved_by_me: Boolean(c.userId && r[`audio_${L}_reviewer_id`] === c.userId) };
        return acc;
      }, {}),
      mine: Boolean(c.userId && r.author_id === c.userId),
      reviewed_by_me: Boolean(c.userId && r.reviewer_id === c.userId),
    }));
    return NextResponse.json({ ok: true, items, can_write: WRITERS.includes(c.role) }, { headers: NO });
  }

  return bad('unknown_query');
}

export async function POST(req: Request) {
  let b: any; try { b = await req.json(); } catch { return bad('invalid_json'); }
  const c = await ctx(req); if ('error' in c) return c.error;
  if (!c.userId) return bad('sign_in', 401);
  if (!STAFF.includes(c.role)) return bad('forbidden', 403);
  const isWriter = WRITERS.includes(c.role);
  const action = String(b?.action || '') as AnyAction;
  if (!ACTIONS.includes(action)) return bad('bad_action');

  // ── إنشاء مسودة ──
  // ── اعتماد القراءة الصوتية: مراجع استمع إلى النص ──
  if (action === 'approve_audio') {
    const lang = String(b?.lang || '');
    if (!AUDIO_LANGS.includes(lang as AudioLang)) return bad('bad_lang');
    const id = String(b?.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return bad('bad_id');
    const L = lang as AudioLang;
    const { data: row } = await c.db.from('free_content_items').select(COLS).eq('id', id).maybeSingle();
    const cur = row as any;
    if (!cur) return bad('not_found', 404);
    const a = approveAudioTransition(
      { status: cur.status, author_id: cur.author_id, translator_id: L === 'ar' ? null : cur[`tr_${L}_translator_id`] },
      cur[`audio_${L}_status`], L, L === 'ar' ? 'ar' : cur[`tr_${L}_status`], c.userId, isWriter,
    );
    if (!a.ok) return bad(a.error, a.error === 'forbidden' ? 403 : 409);
    const { data: upd, error } = await c.db.from('free_content_items').update({
      [`audio_${L}_status`]: 'approved', [`audio_${L}_reviewer_id`]: c.userId, updated_at: new Date().toISOString(),
    }).eq('id', id).eq('status', 'published').eq(`audio_${L}_status`, 'none').select('id').maybeSingle();
    if (error) return bad(error.message.includes('audio_') ? 'audio_guard' : error.message, 500);
    if (!upd) return bad('state_changed', 409);
    return NextResponse.json({ ok: true, id, lang, audio_status: 'approved' }, { headers: NO });
  }

  // ── ترجمة: حفظ مسودة لغة (en أو fr) ──
  if (action === 'translate' || action === 'approve_translation') {
    const lang = String(b?.lang || '');
    if (!isTrLang(lang)) return bad('bad_lang');
    const f = trFields(lang as TrLang);
    const id = String(b?.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return bad('bad_id');
    const { data: row } = await c.db.from('free_content_items').select(COLS).eq('id', id).maybeSingle();
    const cur = row as any;
    if (!cur) return bad('not_found', 404);
    if (action === 'translate') {
      const t = translateTransition({ author_id: cur.author_id, status: cur.status }, c.userId, isWriter);
      if (!t.ok) return bad(t.error, t.error === 'forbidden' ? 403 : 409);
      const v = validateTranslation({ title: b?.title, body: b?.body, source: b?.source });
      if (!v.ok) return bad('invalid', 422, { errors: v.errors });
      const { data: upd, error } = await c.db.from('free_content_items').update({
        [f.title]: v.value.title, [f.body]: v.value.body, [f.source]: v.value.source,
        [f.status]: 'draft', [f.translator]: c.userId, [f.reviewer]: null, updated_at: new Date().toISOString(),
        // الصوت يصف النص السابق: يُسحب مع تغيير الترجمة، ويُعاد رفعه واعتماده.
        // القراءة الصوتية تصف النص السابق: تُسحب مع إعادة المسودة، ويُعاد اعتمادها.
        ...(lang === 'en' || lang === 'fr' ? { [`audio_${lang}_status`]: 'none', [`audio_${lang}_reviewer_id`]: null } : {}),
      }).eq('id', id).eq('status', cur.status).select('id').maybeSingle();
      if (error) return bad(error.message, 500);
      if (!upd) return bad('state_changed', 409);
      return NextResponse.json({ ok: true, id, lang, tr_status: 'draft' }, { headers: NO });
    }
    // approve_translation
    const a = approveTranslationTransition({ author_id: cur.author_id, status: cur.status, tr_status: cur[f.status], translator_id: cur[f.translator] }, c.userId, isWriter);
    if (!a.ok) return bad(a.error, a.error === 'forbidden' ? 403 : 409);
    const { data: upd, error } = await c.db.from('free_content_items').update({
      [f.status]: 'approved', [f.reviewer]: c.userId, updated_at: new Date().toISOString(),
    }).eq('id', id).eq(f.status, 'draft').select('id').maybeSingle();
    if (error) return bad(error.message.includes('tr_') ? 'translation_guard' : error.message, 500);
    if (!upd) return bad('state_changed', 409);
    return NextResponse.json({ ok: true, id, lang, tr_status: 'approved' }, { headers: NO });
  }

  // ── إنشاء مسودة ──
  if (action === 'create') {
    const t = transition(null, 'create', c.userId, isWriter);
    if (!t.ok) return bad(t.error, 403);
    const qz0 = quizInput(b);
    if (!qz0.ok) return bad('invalid', 422, { errors: qz0.errors });
    if (String(b?.kind || 'article') === 'book') {
      const bv = validateBook(b);
      if (!bv.ok) return bad('invalid', 422, { errors: bv.errors });
      const bslug = makeSlug('book', new Date(), randomBytes(3).toString('base64url'));
      const { data: bd, error: be } = await c.db.from('free_content_items').insert({
        kind: 'book', slug: bslug, title_ar: bv.value.title, book_data: bv.value.data, body_ar: bv.value.body,
        rights: bv.value.rights, source_ar: bv.value.source, status: 'draft', author_id: c.userId,
        ...(qz0.value !== undefined ? { quiz_data: qz0.value } : {}),
      }).select('id, slug').single();
      if (be) return bad(be.message, 500);
      return NextResponse.json({ ok: true, id: (bd as any).id, slug: (bd as any).slug, status: 'draft', kind: 'book' }, { headers: NO });
    }
    if (String(b?.kind || 'article') === 'lesson') {
      const lv = validateLesson(b);
      if (!lv.ok) return bad('invalid', 422, { errors: lv.errors });
      const lslug = makeSlug('lesson', new Date(), randomBytes(3).toString('base64url'));
      const { data: ld, error: le } = await c.db.from('free_content_items').insert({
        kind: 'lesson', slug: lslug, title_ar: lv.value.title, goal_ar: lv.value.goal, body_ar: lv.value.body, practice_ar: lv.value.practice,
        rights: lv.value.rights, source_ar: lv.value.source, status: 'draft', author_id: c.userId,
        ...(qz0.value !== undefined ? { quiz_data: qz0.value } : {}),
      }).select('id, slug').single();
      if (le) return bad(le.message, 500);
      return NextResponse.json({ ok: true, id: (ld as any).id, slug: (ld as any).slug, status: 'draft', kind: 'lesson' }, { headers: NO });
    }
    const v = validateArticle(b);
    if (!v.ok) return bad('invalid', 422, { errors: v.errors });
    const slug = makeSlug('article', new Date(), randomBytes(3).toString('base64url'));
    const { data, error } = await c.db.from('free_content_items').insert({
      kind: 'article', slug, title_ar: v.value.title, body_ar: v.value.body, rights: v.value.rights, source_ar: v.value.source,
      status: 'draft', author_id: c.userId,
      ...(qz0.value !== undefined ? { quiz_data: qz0.value } : {}),
    }).select('id, slug').single();
    if (error) return bad(error.message, 500);
    return NextResponse.json({ ok: true, id: (data as any).id, slug: (data as any).slug, status: 'draft' }, { headers: NO });
  }

  // ── إجراءات على مقال موجود ──
  const id = String(b?.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return bad('bad_id');
  const { data: row } = await c.db.from('free_content_items').select(COLS).eq('id', id).maybeSingle();
  const cur = row as any;
  const article = cur ? { author_id: cur.author_id, status: cur.status as FreeStatus, rights: cur.rights, source_ar: cur.source_ar, kind: cur.kind } : null;
  const t = transition(article, action as Action, c.userId, isWriter, b?.note);
  if (!t.ok) return bad(t.error, t.error === 'not_found' ? 404 : 409);

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: t.to, updated_at: now };
  if (action === 'update') {
    const qz = quizInput(b);
    if (!qz.ok) return bad('invalid', 422, { errors: qz.errors });
    if (qz.value !== undefined) patch.quiz_data = qz.value;
    if (cur.kind === 'lesson') {
      const lv = validateLesson({ title: b?.title ?? cur.title_ar, goal: b?.goal ?? cur.goal_ar, body: b?.body ?? cur.body_ar, practice: b?.practice ?? cur.practice_ar, rights: b?.rights ?? cur.rights, source: b?.source ?? cur.source_ar });
      if (!lv.ok) return bad('invalid', 422, { errors: lv.errors });
      Object.assign(patch, { title_ar: lv.value.title, goal_ar: lv.value.goal, body_ar: lv.value.body, practice_ar: lv.value.practice, rights: lv.value.rights, source_ar: lv.value.source });
    } else if (cur.kind === 'book') {
      const d = (cur.book_data || {}) as any;
      const bv = validateBook({ title: b?.title ?? cur.title_ar, author: b?.author ?? d.author, publisher: b?.publisher ?? d.publisher, year: b?.year ?? d.year, why: b?.why ?? d.why, points: b?.points ?? d.points, takeaway: b?.takeaway ?? d.takeaway, for_whom: b?.for_whom ?? d.for_whom, rights: b?.rights ?? cur.rights, source: b?.source ?? cur.source_ar });
      if (!bv.ok) return bad('invalid', 422, { errors: bv.errors });
      Object.assign(patch, { title_ar: bv.value.title, book_data: bv.value.data, body_ar: bv.value.body, rights: bv.value.rights, source_ar: bv.value.source });
    } else {
      const v = validateArticle({ title: b?.title ?? cur.title_ar, body: b?.body ?? cur.body_ar, rights: b?.rights ?? cur.rights, source: b?.source ?? cur.source_ar });
      if (!v.ok) return bad('invalid', 422, { errors: v.errors });
      Object.assign(patch, { title_ar: v.value.title, body_ar: v.value.body, rights: v.value.rights, source_ar: v.value.source });
    }
  }
  if (action === 'approve') { patch.reviewer_id = c.userId; patch.published_at = now; patch.return_note = null; }
  if (action === 'return') patch.return_note = String(b?.note || '').trim().slice(0, 300);
  if (action === 'submit') patch.return_note = null;

  // تحديث بشرط الحالة الحالية: لو تغيّرت في الأثناء يفشل بدل أن يكتب فوقها
  const { data: updated, error } = await c.db.from('free_content_items').update(patch).eq('id', id).eq('status', cur.status).select('id, slug, status').maybeSingle();
  if (error) return bad(error.message.includes('free_content_publish_guard') ? 'publish_guard' : error.message, 500);
  if (!updated) return bad('state_changed', 409);
  return NextResponse.json({ ok: true, id, slug: (updated as any).slug, status: (updated as any).status }, { headers: NO });
}
