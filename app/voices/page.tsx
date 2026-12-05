// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PortalShell, useLang } from '../components/PortalShell';
import type { PublicQuote } from '../../lib/voices/voices';

export default function VoicesPage() { return <PortalShell><Inner /></PortalShell>; }

function Inner() {
  const { lang } = useLang();
  const ar = lang === 'ar';
  const [ready, setReady] = useState<boolean | null>(null);
  const [quotes, setQuotes] = useState<PublicQuote[]>([]);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    fetch('/api/voices?public=1', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => { setReady(!!j.ready); setQuotes(j.quotes || []); setTotal(Number(j.total) || 0); })
      .catch(() => setReady(false));
  }, []);

  return (
    <main className="pt-main">
      <section className="pt-pagehead"><div className="pt-wrap">
        <div className="pt-crumbs"><Link href="/">{ar ? 'الرئيسة' : 'Home'}</Link> / <span>{ar ? 'تجربتي مع أثر' : 'My experience with Athar'}</span></div>
        <h1>{ar ? 'تجربتي مع أثر' : 'My experience with Athar'}</h1>
        <p>{ar ? 'ما يقوله من جرّبوا أَثَر، كما كتبوه، بعد مراجعة بشرية وموافقة كاتبه.' : 'What people who tried Athar say, as they wrote it, after human review and the author’s consent.'}</p>
        <p><Link className="pt-btn" href="/voices/write">{ar ? 'اكتب رأيك' : 'Share your view'}</Link></p>
      </div></section>

      <section className="pt-sec"><div className="pt-wrap">
        {ready === null && <p>{ar ? 'جارٍ التحميل…' : 'Loading…'}</p>}
        {ready === false && (
          <p>{ar ? 'نجمع الآراء الأولى، وتظهر هنا بعد اعتمادها. شكرًا لصبرك.' : 'We are gathering the first voices. They appear here once approved. Thank you for your patience.'}</p>
        )}
        {ready === true && (<>
          <p style={{ marginBottom: 14, opacity: 0.85 }}>{ar ? `عدد الآراء المعتمدة: ${total}` : `Approved views: ${total}`}</p>
          <div className="pt-grid">
            {quotes.map(q => (
              <figure key={q.id} className="pt-card" style={{ margin: 0 }}>
                <blockquote style={{ margin: 0, textAlign: 'justify' }}>{q.body}</blockquote>
                <figcaption style={{ marginTop: 8, opacity: 0.8 }}>
                  {q.name ? `${q.name} · ` : ''}{q.kind_ar} · {q.about_ar}
                </figcaption>
              </figure>
            ))}
          </div>
        </>)}
      </div></section>
    </main>
  );
}
