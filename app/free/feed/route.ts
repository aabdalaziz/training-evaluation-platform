// P86-ز — ملف RSS للمساحة الحرة: يقرأ المواد المنشورة فقط من الواجهة العامة للمساحة الحرة، بلا بيانات شخصية.
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SITE = 'https://athar-portal.com';

type Row = { slug: string; title: string; description: string; category: string; published_at: string | null };

/* XML 1.0 لا يقبل محارف التحكم، ويجب الهروب من الرموز الخاصة */
const clean = (s: string) => String(s || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const esc = (s: string) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const short = (s: string, n = 300) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s);

export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const get = (path: string) => fetch(`${origin}${path}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
  const [a, l, b] = await Promise.all([
    get('/api/free?list=1'),
    get('/api/free?list=1&kind=lesson'),
    get('/api/free?list=1&kind=book'),
  ]);

  const rows: Row[] = [];
  for (const it of (a?.ok ? a.items : []) as any[]) {
    rows.push({ slug: it.slug, title: it.title, description: short((it.body || []).join(' ')), category: 'مقال', published_at: it.published_at });
  }
  for (const it of (l?.ok ? l.items : []) as any[]) {
    rows.push({ slug: it.slug, title: it.title, description: short(it.goal || ''), category: 'ركن درس 2 دقيقة', published_at: it.published_at });
  }
  for (const it of (b?.ok ? b.items : []) as any[]) {
    rows.push({ slug: it.slug, title: it.title, description: short(it.why || ''), category: 'ملخص كتاب', published_at: it.published_at });
  }
  rows.sort((x, y) => (Date.parse(y.published_at || '') || 0) - (Date.parse(x.published_at || '') || 0));

  const items = rows.map((r) => {
    const link = `${SITE}/free/${r.slug}`;
    const date = r.published_at ? new Date(r.published_at) : null;
    return [
      '    <item>',
      `      <title>${esc(r.title)}</title>`,
      `      <link>${esc(link)}</link>`,
      `      <guid isPermaLink="true">${esc(link)}</guid>`,
      `      <category>${esc(r.category)}</category>`,
      `      <description>${esc(r.description)}</description>`,
      date && !isNaN(date.getTime()) ? `      <pubDate>${date.toUTCString()}</pubDate>` : '',
      '    </item>',
    ].filter(Boolean).join('\n');
  }).join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>المساحة الحرة — أَثَر</title>',
    `    <link>${esc(`${SITE}/free`)}</link>`,
    '    <description>مقالات ودروس وملخصات كتب من فريق أَثَر، تُنشر بعد مراجعة بشرية.</description>',
    '    <language>ar</language>',
    `    <atom:link href="${esc(`${SITE}/free/feed`)}" rel="self" type="application/rss+xml" />`,
    items,
    '  </channel>',
    '</rss>',
    '',
  ].filter((x) => x !== '').join('\n');

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
