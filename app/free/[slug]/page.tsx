'use client';
// P86-ب — صفحة مقال واحد من المساحة الحرة (منشور فقط؛ غير المنشور = غير موجود).
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

type Item = { slug: string; title: string; body: string[]; rights_label: string; source: string; published_at: string | null };
const PAPER = '#FBF4EE', PLUM = '#3A1F36', CORAL = '#D4614A', INK = '#2A1626';

export default function FreeArticlePage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || '');
  const [item, setItem] = useState<Item | null | 'missing'>(null);

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    fetch(`/api/free?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then(async (r) => { const j = await r.json().catch(() => null); if (alive) setItem(r.ok && j?.ok ? j.item : 'missing'); })
      .catch(() => alive && setItem('missing'));
    return () => { alive = false; };
  }, [slug]);

  return (
    <main dir="rtl" lang="ar" style={{ minHeight: '100vh', background: PAPER, color: INK, fontFamily: 'system-ui, sans-serif', padding: '32px 16px 60px' }}>
      <article style={{ maxWidth: 680, margin: '0 auto' }}>
        <Link href="/free" style={{ color: CORAL, fontWeight: 800, fontSize: 14, textDecoration: 'none' }}>← المساحة الحرة</Link>

        {item === null && <p style={{ color: PLUM, marginTop: 16 }}>…</p>}
        {item === 'missing' && (
          <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '18px 16px', marginTop: 16 }}>
            هذا المقال غير متاح.
          </div>
        )}

        {item && item !== 'missing' && (
          <>
            <h1 style={{ margin: '14px 0 8px', fontSize: 28, lineHeight: 1.5, color: PLUM }}>{item.title}</h1>
            <div style={{ fontSize: 12, color: '#8A7A84', marginBottom: 18 }}>
              {item.published_at ? new Date(item.published_at).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }) : ''} · {item.rights_label} · المصدر: {item.source}
            </div>
            <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '20px 20px' }}>
              {item.body.map((p, i) => (
                <p key={i} style={{ margin: i === 0 ? 0 : '14px 0 0', fontSize: 17, lineHeight: 2, textAlign: 'justify', direction: 'rtl' }}>{p}</p>
              ))}
            </div>
          </>
        )}
      </article>
    </main>
  );
}
