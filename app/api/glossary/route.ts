/**
 * موسوعة أثر — واجهة القراءة.
 *  GET ?list=1            → عام: المداخل المنشورة فقط (وإن لم توجد فالقائمة فارغة)
 *  GET ?staff=1 (طاقم)    → كل المداخل بحالاتها، مع حقول التحقق الداخلية
 * المفتاح السري يُستعمل على الخادم فقط. الزائر يقرأ بمفتاح anon، وRLS يمنع غير المنشور عنه.
 */
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { publicEntry, sortPublic } from '../../../lib/glossary/entry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STAFF = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER', 'QUALITY_ANALYST'];
const NO_STORE = { 'Cache-Control': 'private, no-store' };
const PUBLIC_CACHE = { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' };

export async function GET(req: Request) {
  const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!URL_ || !ANON) return NextResponse.json({ ok: false, error: 'server_not_configured' }, { status: 500, headers: NO_STORE });

  const u = new URL(req.url);

  if (u.searchParams.get('staff') === '1') {
    if (!SVC) return NextResponse.json({ ok: false, error: 'server_not_configured' }, { status: 500, headers: NO_STORE });
    const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    const db = createClient(URL_, SVC, { auth: { persistSession: false } });
    const { data: user } = token ? await db.auth.getUser(token) : { data: null as any };
    const uid = user?.user?.id;
    if (!uid) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: NO_STORE });
    const { data: prof } = await db.from('profiles').select('role').eq('id', uid).maybeSingle();
    if (!STAFF.includes(String((prof as any)?.role || '').toUpperCase())) {
      return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403, headers: NO_STORE });
    }
    const { data, error } = await db.from('glossary_entries').select('*').order('chapter_id').limit(2000);
    if (error) return NextResponse.json({ ok: false, error: 'read_failed' }, { status: 500, headers: NO_STORE });
    const items = ((data || []) as any[]).map((r) => ({
      ...publicEntry(r),
      status: r.status,
      verification: r.verification,
      verification_note: r.verification_note,
      verification_source: r.verification_source,
      reference_urls: r.reference_urls,
    }));
    return NextResponse.json({ ok: true, items }, { headers: NO_STORE });
  }

  if (u.searchParams.get('list') === '1') {
    const db = createClient(URL_, ANON, { auth: { persistSession: false } });
    const { data, error } = await db
      .from('glossary_entries')
      .select('id, chapter_id, chapter_ar, term_ar, term_en, term_fr, acronym, operational_definition_ar')
      .eq('status', 'published')
      .limit(2000);
    if (error) return NextResponse.json({ ok: false, error: 'read_failed' }, { status: 500, headers: NO_STORE });
    const items = sortPublic(((data || []) as any[]).map(publicEntry).filter(Boolean) as any);
    return NextResponse.json({ ok: true, items }, { headers: PUBLIC_CACHE });
  }

  return NextResponse.json({ ok: false, error: 'bad_request' }, { status: 400, headers: NO_STORE });
}
