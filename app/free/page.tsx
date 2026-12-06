'use client';
// P86-ب — «المساحة الحرة»: قائمة مقالات الأسبوع المنشورة بعد المراجعة البشرية.
import { useEffect, useState } from 'react';
import Link from 'next/link';

type Item = { slug: string; title: string; body: string[]; rights_label: string; source: string; published_at: string | null };
type LessonItem = { slug: string; title: string; goal: string; minutes: number; published_at: string | null };
type BookItem = { slug: string; title: string; author: string; why: string; minutes: number; published_at: string | null };
const PAPER = '#FBF4EE', PLUM = '#3A1F36', CORAL = '#D4614A', INK = '#2A1626';
const snip = (t: string, n = 180) => (t.length > n ? t.slice(0, n).trimEnd() + '…' : t);

export default function FreeSpacePage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState(false);
  /* P86-د: أحدث درس منشور (يظهر القسم فقط إن وُجد) */
  const [lesson, setLesson] = useState<LessonItem | null>(null);
  /* P86-هـ: أحدث ملخص كتاب منشور (يظهر القسم فقط إن وُجد) */
  const [book, setBook] = useState<BookItem | null>(null);
  useEffect(() => {
    fetch('/api/free?list=1', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => (j?.ok ? setItems(j.items) : setErr(true)))
      .catch(() => setErr(true));
    fetch('/api/free?list=1&kind=lesson', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (j?.ok && Array.isArray(j.items) && j.items.length) setLesson(j.items[0]); })
      .catch(() => {});
    fetch('/api/free?list=1&kind=book', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (j?.ok && Array.isArray(j.items) && j.items.length) setBook(j.items[0]); })
      .catch(() => {});
  }, []);

  return (
    <main dir="rtl" lang="ar" style={{ minHeight: '100vh', background: PAPER, color: INK, fontFamily: 'system-ui, sans-serif', padding: '32px 16px 60px' }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <header style={{ marginBottom: 20 }}>
          <div style={{ color: CORAL, fontWeight: 800, fontSize: 13 }}>المساحة الحرة</div>
          <h1 style={{ margin: '4px 0 6px', fontSize: 28, color: PLUM }}>مقال الأسبوع</h1>
          <p style={{ margin: 0, color: '#6B5A66', fontSize: 14, lineHeight: 1.8 }}>
            مقالات من فريق أَثَر، تُنشر بعد مراجعة بشرية، ولكل مقال مصدره وحالة حقوقه.
          </p>
        </header>

        {lesson && (
          <section aria-label="ركن درس 2 دقيقة" style={{ background: '#fff', border: '1px solid #EADBCB', borderInlineStart: `5px solid ${PLUM}`, borderRadius: 14, padding: '16px 18px', marginBottom: 16 }}>
            <div style={{ color: CORAL, fontWeight: 800, fontSize: 13 }}>ركن درس 2 دقيقة · نحو {lesson.minutes} دقيقة</div>
            <Link href={`/free/${lesson.slug}`} style={{ display: 'block', marginTop: 6, color: PLUM, fontWeight: 900, fontSize: 19, textDecoration: 'none' }}>{lesson.title}</Link>
            {lesson.goal && <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.8, color: '#6B5A66', textAlign: 'justify' }}>{lesson.goal}</p>}
          </section>
        )}

        {book && (
          <section aria-label="ملخص كتاب" style={{ background: '#fff', border: '1px solid #EADBCB', borderInlineStart: `5px solid ${CORAL}`, borderRadius: 14, padding: '16px 18px', marginBottom: 16 }}>
            <div style={{ color: CORAL, fontWeight: 800, fontSize: 13 }}>ملخص كتاب · نحو {book.minutes} دقائق</div>
            <Link href={`/free/${book.slug}`} style={{ display: 'block', marginTop: 6, color: PLUM, fontWeight: 900, fontSize: 19, textDecoration: 'none' }}>{book.title}</Link>
            <div style={{ marginTop: 4, fontSize: 13, color: '#6B5A66' }}>{book.author}</div>
            <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.8, color: '#6B5A66', textAlign: 'justify' }}>{snip(book.why)}</p>
          </section>
        )}

        {err && <p role="alert" style={{ color: '#9A3B2C', fontWeight: 700 }}>تعذّر تحميل المقالات الآن، حاول لاحقاً.</p>}
        {!err && items === null && <p style={{ color: PLUM }}>…</p>}
        {items && items.length === 0 && (
          <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '18px 16px', textAlign: 'justify' }}>
            لا يوجد مقال منشور بعد. يُنشر المقال بعد مراجعته من طاقم أَثَر.
          </div>
        )}

        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 12 }}>
          {(items || []).map((it) => (
            <li key={it.slug} style={{ background: '#fff', border: '1px solid #EADBCB', borderInlineStart: `5px solid ${CORAL}`, borderRadius: 14, padding: '16px 18px' }}>
              <Link href={`/free/${it.slug}`} style={{ color: PLUM, fontWeight: 900, fontSize: 19, textDecoration: 'none' }}>{it.title}</Link>
              <div style={{ marginTop: 6, fontSize: 12, color: '#8A7A84' }}>
                {it.published_at ? new Date(it.published_at).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }) : ''} · {it.rights_label}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
