'use client';
// P86-ب — صفحة مقال واحد من المساحة الحرة (منشور فقط؛ غير المنشور = غير موجود).
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import FreeListen from '../../components/FreeListen';

type Item = { slug: string; title: string; body: string[]; rights_label: string; source: string; published_at: string | null; served_lang: 'ar' | 'en' | 'fr'; available_langs: ('ar' | 'en' | 'fr')[]; audio_langs: ('ar' | 'en' | 'fr')[]; disclosure: string };
const UI: Record<string, { listen: string; card: string }> = {
  ar: { listen: 'استماع إلى المقال', card: 'تحميل بطاقة المشاركة' },
  en: { listen: 'Listen to the article', card: 'Download share card' },
  fr: { listen: "Écouter l'article", card: 'Télécharger la carte' },
};
const LANG_LABEL: Record<string, string> = { ar: 'العربية', en: 'English', fr: 'Français' };
const PAPER = '#FBF4EE', PLUM = '#3A1F36', CORAL = '#D4614A', INK = '#2A1626';

export default function FreeArticlePage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || '');
  const [item, setItem] = useState<Item | null | 'missing' | 'lesson' | 'book'>(null);
  /* P86-د: الدرس له شكل مختلف (هدف وخطوة عملية)؛ يُعرض في مسار منفصل */
  const [lesson, setLesson] = useState<any>(null);
  /* P86-هـ: ملخص الكتاب له شكل خاص (مؤلف وأفكار وخلاصة) */
  const [book, setBook] = useState<any>(null);
  const [lang, setLang] = useState<'ar' | 'en' | 'fr'>('ar');
  useEffect(() => {
    const l = new URLSearchParams(window.location.search).get('lang');
    if (l === 'en' || l === 'fr') setLang(l);
  }, []);

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    fetch(`/api/free?slug=${encodeURIComponent(slug)}&lang=${lang}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!alive) return;
        if (r.ok && j?.ok && j.item?.kind === 'lesson') { setLesson(j.item); setItem('lesson'); return; }
        if (r.ok && j?.ok && j.item?.kind === 'book') { setBook(j.item); setItem('book'); return; }
        setItem(r.ok && j?.ok ? j.item : 'missing');
      })
      .catch(() => alive && setItem('missing'));
    return () => { alive = false; };
  }, [slug, lang]);

  const served = item && typeof item === 'object' ? item.served_lang : 'ar';
  const dir = served === 'ar' ? 'rtl' : 'ltr';
  return (
    <main dir={dir} lang={served} style={{ minHeight: '100vh', background: PAPER, color: INK, fontFamily: 'system-ui, sans-serif', padding: '32px 16px 60px' }}>
      <article style={{ maxWidth: 680, margin: '0 auto' }}>
        <Link href="/free" style={{ color: CORAL, fontWeight: 800, fontSize: 14, textDecoration: 'none' }}>← المساحة الحرة</Link>

        {item === null && <p style={{ color: PLUM, marginTop: 16 }}>…</p>}
        {item === 'missing' && (
          <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '18px 16px', marginTop: 16 }}>
            هذا المقال غير متاح.
          </div>
        )}

        {item === 'book' && book && (
          <>
            <p style={{ margin: '14px 0 0', fontSize: 13, fontWeight: 800, color: CORAL }}>ملخص كتاب · نحو {book.minutes} دقيقة</p>
            <h1 style={{ margin: '10px 0 6px', fontSize: 28, lineHeight: 1.5, color: PLUM }}>{book.title}</h1>
            <div style={{ fontSize: 14, color: '#5C4858', marginBottom: 14 }}>
              {book.author}{book.publisher ? ` · ${book.publisher}` : ''}{book.year ? ` · ${book.year}` : ''}
            </div>
            <div style={{ fontSize: 12, color: '#8A7A84', marginBottom: 14 }}>
              {book.published_at ? new Date(book.published_at).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }) : ''} · {book.rights === 'ours' ? 'محتوانا' : (book.source || '')}
            </div>
            <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '20px 20px' }}>
              <h2 style={{ margin: '0 0 8px', fontSize: 17, color: PLUM }}>لماذا يستحق القراءة</h2>
              <p style={{ margin: 0, fontSize: 17, lineHeight: 2, textAlign: 'justify', direction: 'rtl' }}>{book.why}</p>
              <h2 style={{ margin: '20px 0 8px', fontSize: 17, color: PLUM }}>الأفكار الرئيسية</h2>
              <ol style={{ margin: 0, paddingInlineStart: 22 }}>
                {book.points.map((p: string, i: number) => (
                  <li key={i} style={{ margin: i === 0 ? 0 : '12px 0 0', fontSize: 16, lineHeight: 1.9, textAlign: 'justify' }}>{p}</li>
                ))}
              </ol>
            </div>
            <div style={{ marginTop: 16, background: '#FFF6EC', border: '1px solid #EADBCB', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ fontWeight: 800, color: PLUM, marginBottom: 6 }}>خلاصة للتطبيق</div>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.9, textAlign: 'justify', direction: 'rtl' }}>{book.takeaway}</p>
            </div>
            <div style={{ marginTop: 12, fontSize: 14, color: '#5C4858' }}><b>لمن يُوصى به:</b> {book.for_whom}</div>
          </>
        )}

        {item === 'lesson' && lesson && (
          <>
            <p style={{ margin: '14px 0 0', fontSize: 13, fontWeight: 800, color: CORAL }}>ركن درس 2 دقيقة · نحو {lesson.minutes} دقيقة</p>
            <h1 style={{ margin: '10px 0 8px', fontSize: 28, lineHeight: 1.5, color: PLUM }}>{lesson.title}</h1>
            {lesson.goal && <p style={{ margin: '0 0 14px', fontSize: 16, lineHeight: 1.9, color: PLUM, textAlign: 'justify' }}><b>الهدف:</b> {lesson.goal}</p>}
            <div style={{ fontSize: 12, color: '#8A7A84', marginBottom: 14 }}>{lesson.published_at ? new Date(lesson.published_at).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }) : ''} · {lesson.rights === 'ours' ? 'محتوانا' : (lesson.source || '')}</div>
            <FreeListen text={[lesson.title, lesson.goal, ...lesson.paragraphs, lesson.practice].filter(Boolean).join('\n')} lang="ar" heading="استماع إلى الدرس" disclosure="قراءة صوتية بصوت آلي من المتصفح، ومراجعة بشرية. النص المكتوب هو المرجع." />
            <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '20px 20px' }}>
              {lesson.paragraphs.map((p: string, i: number) => (
                <p key={i} style={{ margin: i === 0 ? 0 : '14px 0 0', fontSize: 17, lineHeight: 2, textAlign: 'justify', direction: 'rtl' }}>{p}</p>
              ))}
            </div>
            {lesson.practice && (
              <div style={{ marginTop: 16, background: '#FFF6EC', border: '1px solid #EADBCB', borderRadius: 14, padding: '16px 18px' }}>
                <div style={{ fontWeight: 800, color: PLUM, marginBottom: 6 }}>خطوة عملية خلال 24 ساعة</div>
                <p style={{ margin: 0, fontSize: 16, lineHeight: 1.9, textAlign: 'justify', direction: 'rtl' }}>{lesson.practice}</p>
              </div>
            )}
          </>
        )}

        {item && typeof item === 'object' && (
          <>
            {item.available_langs.length > 1 && (
              <nav aria-label="اللغة" style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                {item.available_langs.map((l) => (
                  <a key={l} href={`?lang=${l}`} onClick={(e) => { e.preventDefault(); setLang(l); }} style={{ fontSize: 13, fontWeight: 800, color: item.served_lang === l ? '#fff' : CORAL, background: item.served_lang === l ? CORAL : 'transparent', border: `1px solid ${CORAL}`, borderRadius: 999, padding: '4px 12px', textDecoration: 'none' }}>{LANG_LABEL[l]}</a>
                ))}
              </nav>
            )}
            <h1 style={{ margin: '14px 0 8px', fontSize: 28, lineHeight: 1.5, color: PLUM }}>{item.title}</h1>
            <div style={{ display: 'grid', gap: 10, margin: '6px 0 14px' }}>
              {item.audio_langs.includes(item.served_lang) && (
                <FreeListen text={[item.title, ...item.body].join('\n')} lang={item.served_lang} heading={UI[item.served_lang].listen} disclosure={item.disclosure} />
              )}
              <a href={`/api/free?slug=${encodeURIComponent(item.slug)}&card=1&lang=${item.served_lang}`} download={`athar-${item.slug}-${item.served_lang}.svg`} style={{ justifySelf: 'start', color: CORAL, fontWeight: 800, fontSize: 14, textDecoration: 'none', border: `1px solid ${CORAL}`, borderRadius: 999, padding: '6px 14px' }}>{UI[item.served_lang].card}</a>
            </div>
            <div style={{ fontSize: 12, color: '#8A7A84', marginBottom: 18 }}>
              {item.published_at ? new Date(item.published_at).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }) : ''} · {item.rights_label} · المصدر: {item.source}
            </div>
            <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '20px 20px' }}>
              {item.body.map((p, i) => (
                <p key={i} style={{ margin: i === 0 ? 0 : '14px 0 0', fontSize: 17, lineHeight: 2, textAlign: 'justify', direction: dir }}>{p}</p>
              ))}
            </div>
          </>
        )}
      </article>
    </main>
  );
}
