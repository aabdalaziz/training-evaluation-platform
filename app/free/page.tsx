'use client';
// P86-ب/د/هـ — «المساحة الحرة»: خلاصة موحّدة للمقالات والدروس وملخصات الكتب المنشورة، مرتبة بأحدث نشر.
import { useEffect, useState } from 'react';
import Link from 'next/link';

type Feed = { kind: 'article' | 'lesson' | 'book'; slug: string; title: string; subtitle?: string; snippet: string; meta: string; published_at: string | null };

const PAPER = '#FBF4EE', PLUM = '#3A1F36', CORAL = '#D4614A', INK = '#2A1626', MUTED = '#6B5A66', FAINT = '#8A7A84';
const KIND: Record<Feed['kind'], { label: string; color: string; bg: string }> = {
  article: { label: 'مقال الأسبوع', color: CORAL, bg: '#FBE7E1' },
  lesson: { label: 'ركن درس 2 دقيقة', color: PLUM, bg: '#EDE3EB' },
  book: { label: 'ملخص كتاب', color: '#8A5A12', bg: '#F7EBD3' },
};
const snip = (t: string, n = 160) => (t.length > n ? t.slice(0, n).trimEnd() + '…' : t);
const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }) : '');

const BTN = { background: 'transparent', color: PLUM, border: '1px solid #D9C7B8', borderRadius: 10, padding: '5px 12px', fontWeight: 800, cursor: 'pointer', fontSize: 12, textDecoration: 'none', display: 'inline-block', fontFamily: 'inherit' } as const;

export default function FreeSpacePage() {
  const [feed, setFeed] = useState<Feed[] | null>(null);
  const [err, setErr] = useState(false);
  /* مشاركة: الأصل يُقرأ في المتصفح فقط، ونسخ الرابط يظهر تأكيداً مؤقتاً */
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => { setOrigin(window.location.origin); }, []);
  const urlOf = (slug: string) => `${origin}/free/${slug}`;
  async function copyLink(slug: string) {
    const u = urlOf(slug);
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('انسخ الرابط', u); }
    setCopied(slug);
    setTimeout(() => setCopied((c) => (c === slug ? null : c)), 2000);
  }

  useEffect(() => {
    let alive = true;
    const get = (u: string) => fetch(u, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    Promise.all([get('/api/free?list=1'), get('/api/free?list=1&kind=lesson'), get('/api/free?list=1&kind=book')]).then(([a, l, b]) => {
      if (!alive) return;
      if (!a?.ok) { setErr(true); return; }
      const items: Feed[] = [];
      for (const it of (a.items || []) as any[]) {
        items.push({ kind: 'article', slug: it.slug, title: it.title, snippet: snip((it.body || []).join(' ')), meta: it.rights_label || '', published_at: it.published_at });
      }
      if (l?.ok && l.items?.[0]) {
        const it = l.items[0];
        items.push({ kind: 'lesson', slug: it.slug, title: it.title, snippet: it.goal || '', meta: `نحو ${it.minutes} دقيقة`, published_at: it.published_at });
      }
      if (b?.ok && b.items?.[0]) {
        const it = b.items[0];
        items.push({ kind: 'book', slug: it.slug, title: it.title, subtitle: it.author, snippet: snip(it.why || ''), meta: `نحو ${it.minutes} دقائق`, published_at: it.published_at });
      }
      items.sort((x, y) => (Date.parse(y.published_at || '') || 0) - (Date.parse(x.published_at || '') || 0));
      setFeed(items);
    });
    return () => { alive = false; };
  }, []);

  return (
    <main dir="rtl" lang="ar" style={{ minHeight: '100vh', background: PAPER, color: INK, fontFamily: 'system-ui, sans-serif', padding: '32px 16px 60px' }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <header style={{ marginBottom: 20 }}>
          <h1 style={{ margin: '4px 0 6px', fontSize: 28, color: PLUM }}>المساحة الحرة</h1>
          <p style={{ margin: 0, color: MUTED, fontSize: 14, lineHeight: 1.8 }}>
            مقالات ودروس وملخصات كتب من فريق أَثَر، تُنشر بعد مراجعة بشرية، ولكل مادة مصدرها وحالة حقوقها.
          </p>
        </header>

        {err && <p role="alert" style={{ color: '#9A3B2C', fontWeight: 700 }}>تعذّر تحميل المحتوى الآن، حاول لاحقاً.</p>}
        {!err && feed === null && <p style={{ color: PLUM }}>…</p>}
        {feed && feed.length === 0 && (
          <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '18px 16px', textAlign: 'justify' }}>
            لا توجد مواد منشورة بعد. تُنشر المادة بعد مراجعتها من طاقم أَثَر.
          </div>
        )}

        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 12 }}>
          {(feed || []).map((it) => {
            const k = KIND[it.kind];
            return (
              <li key={`${it.kind}-${it.slug}`} style={{ background: '#fff', border: '1px solid #EADBCB', borderInlineStart: `5px solid ${k.color}`, borderRadius: 14, padding: '16px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ background: k.bg, color: k.color, borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 800 }}>{k.label}</span>
                  <span style={{ fontSize: 12, color: FAINT }}>{it.meta}</span>
                </div>
                <Link href={`/free/${it.slug}`} style={{ display: 'block', marginTop: 8, color: PLUM, fontWeight: 900, fontSize: 19, textDecoration: 'none' }}>{it.title}</Link>
                {it.subtitle && <div style={{ marginTop: 2, fontSize: 13, color: MUTED }}>{it.subtitle}</div>}
                {it.snippet && <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.8, color: MUTED, textAlign: 'justify' }}>{it.snippet}</p>}
                <div style={{ marginTop: 8, fontSize: 12, color: FAINT }}>{dateOf(it.published_at)}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => void copyLink(it.slug)} style={BTN}>{copied === it.slug ? 'تم نسخ الرابط ✓' : 'نسخ الرابط'}</button>
                  <a href={`https://wa.me/?text=${encodeURIComponent(`${it.title}${origin ? ` — ${urlOf(it.slug)}` : ''}`)}`} target="_blank" rel="noopener noreferrer" style={BTN}>مشاركة عبر واتساب</a>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
