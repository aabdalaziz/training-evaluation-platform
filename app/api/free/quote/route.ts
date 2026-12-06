// P86-G — «اقتباس الأسبوع»: بطاقة SVG لأحدث مقال منشور (عام، بلا تسجيل، بلا حفظ).
//  GET /api/free/quote → image/svg+xml
// المقال يُختار من المنشور فقط، ويُقتطع الاقتباس من أول جملة، والرابط يعود إلى المقال.
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { buildCardSvg, quoteFrom } from '../../../../lib/free/card';

export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';

export async function GET() {
  const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL; const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!URL_ || !SVC) return NextResponse.json({ ok: false, error: 'server_not_configured' }, { status: 500 });
  const db = createClient(URL_, SVC, { auth: { persistSession: false } });
  const { data } = await db.from('free_content_items')
    .select('slug, title_ar, body_ar')
    .eq('kind', 'article').eq('status', 'published')
    .order('published_at', { ascending: false }).limit(1).maybeSingle();
  const row = data as { slug: string; title_ar: string; body_ar: string } | null;
  if (!row) return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 });
  const svg = buildCardSvg({
    title: row.title_ar,
    quote: quoteFrom(row.body_ar),
    url: `athar-portal.com/free/${row.slug}`,
    lang: 'ar',
  });
  return new NextResponse(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
