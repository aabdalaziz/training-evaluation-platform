'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
// P86-د — بطاقة «ركن درس 2 دقيقة» على الصفحة الرئيسة: أحدث درس منشور فقط، وتختفي إن لم يوجد.
// الدروس بالعربية حتى الآن، فتُعرض البطاقة في الواجهة العربية فقط.
import { useEffect, useState } from 'react';
import Link from 'next/link';

type LessonItem = { slug: string; title: string; goal: string; minutes: number; published_at: string | null };
const PLUM = '#3A1F36', CORAL = '#D4614A';

export default function FreeLessonCard({ lang = 'ar' }: { lang?: string }) {
  const [lesson, setLesson] = useState<LessonItem | null>(null);
  useEffect(() => {
    if (lang !== 'ar') return;
    let alive = true;
    fetch('/api/free?list=1&kind=lesson', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (alive && j?.ok && Array.isArray(j.items) && j.items.length) setLesson(j.items[0]); })
      .catch(() => {});
    return () => { alive = false; };
  }, [lang]);

  if (lang !== 'ar' || !lesson) return null;
  return (
    <section aria-label="ركن درس 2 دقيقة" dir="rtl" style={{ maxWidth: 1100, margin: '18px auto', padding: '0 16px' }}>
      <div style={{ background: '#fff', border: '1px solid #EADBCB', borderInlineStart: `5px solid ${CORAL}`, borderRadius: 16, padding: '18px 20px' }}>
        <div style={{ color: CORAL, fontWeight: 800, fontSize: 13 }}>ركن درس 2 دقيقة · نحو {lesson.minutes} دقيقة</div>
        <Link href={`/free/${lesson.slug}`} style={{ display: 'block', marginTop: 6, color: PLUM, fontWeight: 900, fontSize: 20, textDecoration: 'none' }}>{lesson.title}</Link>
        {lesson.goal && <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.9, color: '#5C4858', textAlign: 'justify' }}>{lesson.goal}</p>}
        <Link href="/free" style={{ display: 'inline-block', marginTop: 10, color: CORAL, fontWeight: 800, fontSize: 14, textDecoration: 'none' }}>المساحة الحرة ←</Link>
      </div>
    </section>
  );
}
