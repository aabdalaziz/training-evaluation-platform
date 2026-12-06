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
const KIND_LABEL: Record<'article' | 'lesson' | 'book', string> = { article: 'مقال', lesson: 'ركن درس 2 دقيقة', book: 'ملخص كتاب' };
const PREF_KEY = 'athar-free-reading';
const TOOL_BTN = (on: boolean) => ({ background: on ? CORAL : 'transparent', color: on ? '#fff' : PLUM, border: `1px solid ${on ? CORAL : '#D9C7B8'}`, borderRadius: 999, padding: '5px 12px', fontWeight: 800, cursor: 'pointer', fontSize: 12, fontFamily: 'inherit' });
/* وضع القراءة: خط أكبر، عمود أضيق، وضع ليلي — تفضيل محلي في متصفح الزائر */
const READ_CSS = `
.athar-read.big p, .athar-read.big li { font-size: 20px !important; line-height: 2.2 !important; }
.athar-read.big article { max-width: 600px !important; }
.athar-read.dark { background: #1E1620 !important; color: #EFE4DA !important; }
.athar-read.dark article div { background: #2A2029 !important; border-color: #3E3040 !important; }
.athar-read.dark article p, .athar-read.dark article li { color: #EFE4DA !important; }
.athar-read.dark article h1, .athar-read.dark article h2, .athar-read.dark article b { color: #F4C7B6 !important; }
.athar-read.dark article a { color: #F4A08A !important; }
`;

/* P86-F: اختبار قصير من 3 أسئلة. الإجابات تُصحَّح على الخادم لحظياً، ولا يُحفظ أي أداء */
type QuizPublic = { questions: { q: string; options: string[] }[] };
type QuizResult = { score: number; total: number; results: { correct: boolean; answer: number; explanation: string }[] };
function QuizBox({ slug }: { slug: string }) {
  const [quiz, setQuiz] = useState<QuizPublic | null>(null);
  const [picked, setPicked] = useState<(number | null)[]>([null, null, null]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`/api/free/quiz?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (alive && j?.ok && Array.isArray(j.questions) && j.questions.length === 3) setQuiz({ questions: j.questions }); })
      .catch(() => { /* لا يظهر الاختبار عند الخطأ */ });
    return () => { alive = false; };
  }, [slug]);
  if (!quiz) return null;
  const done = picked.every((p) => p !== null);
  async function check() {
    setBusy(true);
    const r = await fetch('/api/free/quiz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug, answers: picked }) });
    const j = await r.json().catch(() => null);
    setBusy(false);
    if (j?.ok) setResult(j as QuizResult);
  }
  return (
    <section aria-label="اختبار قصير" style={{ marginTop: 28, background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '18px 18px' }}>
      <h2 style={{ fontSize: 18, color: PLUM, margin: '0 0 4px' }}>اختبار قصير</h2>
      <p style={{ margin: '0 0 12px', fontSize: 13, color: '#8A7A84' }}>ثلاثة أسئلة عن المادة. لا يُحفظ أداؤك.</p>
      <div style={{ display: 'grid', gap: 16 }}>
        {quiz.questions.map((x, i) => {
          const r = result?.results[i];
          return (
            <fieldset key={i} style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 800, color: PLUM, fontSize: 15, marginBottom: 6 }}>{i + 1}. {x.q}</legend>
              <div style={{ display: 'grid', gap: 6 }}>
                {x.options.map((o, k) => {
                  const isPick = picked[i] === k;
                  const mark = r ? (k === r.answer ? '✓ ' : isPick && !r.correct ? '✗ ' : '') : '';
                  return (
                    <label key={k} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 10px', borderRadius: 10, border: '1px solid #EADBCB', background: isPick ? '#FBF0EA' : '#fff', cursor: result ? 'default' : 'pointer', fontSize: 15 }}>
                      <input type="radio" name={`q-${i}`} checked={isPick} disabled={Boolean(result)} onChange={() => setPicked((p) => p.map((v, j) => (j === i ? k : v)))} />
                      <span>{mark}{o}</span>
                    </label>
                  );
                })}
              </div>
              {r && <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.8, color: r.correct ? '#2E7D6B' : '#9A3B2C' }}>{r.correct ? 'إجابة صحيحة. ' : 'ليست الإجابة الصحيحة. '}{r.explanation}</p>}
            </fieldset>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 16 }}>
        {!result && <button type="button" disabled={!done || busy} onClick={() => void check()} style={{ background: CORAL, color: '#fff', border: 0, borderRadius: 10, padding: '8px 16px', fontWeight: 800, cursor: done && !busy ? 'pointer' : 'default', opacity: done ? 1 : 0.5, fontFamily: 'inherit' }}>تحقق من إجاباتي</button>}
        {result && <>
          <span role="status" style={{ fontWeight: 900, color: PLUM }}>أجبت {result.score} من {result.total} إجابات صحيحة</span>
          <button type="button" onClick={() => { setResult(null); setPicked([null, null, null]); }} style={{ background: 'transparent', color: PLUM, border: '1px solid #D9C7B8', borderRadius: 10, padding: '6px 14px', fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>إعادة الاختبار</button>
        </>}
      </div>
    </section>
  );
}

export default function FreeArticlePage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || '');
  const [item, setItem] = useState<Item | null | 'missing' | 'lesson' | 'book'>(null);
  /* P86-د: الدرس له شكل مختلف (هدف وخطوة عملية)؛ يُعرض في مسار منفصل */
  const [lesson, setLesson] = useState<any>(null);
  /* P86-هـ: ملخص الكتاب له شكل خاص (مؤلف وأفكار وخلاصة) */
  const [book, setBook] = useState<any>(null);
  const [lang, setLang] = useState<'ar' | 'en' | 'fr'>('ar');
  const [theme, setTheme] = useState<{ big: boolean; dark: boolean }>({ big: false, dark: false });
  const [related, setRelated] = useState<any[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(window.localStorage.getItem(PREF_KEY) || '{}');
      setTheme({ big: Boolean(v.big), dark: Boolean(v.dark) });
    } catch { /* تخزين غير متاح */ }
  }, []);
  const toggleTheme = (k: 'big' | 'dark') => setTheme((t) => {
    const next = { ...t, [k]: !t[k] };
    try { window.localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* تخزين غير متاح */ }
    return next;
  });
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
  const kindNow: 'article' | 'lesson' | 'book' | null = item === 'lesson' ? 'lesson' : item === 'book' ? 'book' : (item && typeof item === 'object') ? 'article' : null;

  /* اقرأ بعدها: أحدث المواد المنشورة من النوع نفسه (بلا وسوم، لأن المواد لا تحمل موضوعاً بعد) */
  useEffect(() => {
    setRelated([]);
    if (!kindNow) return;
    let alive = true;
    const q = kindNow === 'article' ? `/api/free?list=1&lang=${lang}` : `/api/free?list=1&kind=${kindNow}`;
    fetch(q, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (alive && j?.ok) setRelated(((j.items || []) as any[]).filter((x) => x.slug !== slug).slice(0, 3)); })
      .catch(() => { /* لا تظهر الكتلة عند الخطأ */ });
    return () => { alive = false; };
  }, [kindNow, slug, lang]);

  const cls = `athar-read${theme.big ? ' big' : ''}${theme.dark ? ' dark' : ''}`;
  return (
    <main dir={dir} lang={served} className={cls} style={{ minHeight: '100vh', background: PAPER, color: INK, fontFamily: 'system-ui, sans-serif', padding: '32px 16px 60px' }}>
      <style>{READ_CSS}</style>
      <article style={{ maxWidth: 680, margin: '0 auto' }}>
        <Link href="/free" style={{ color: CORAL, fontWeight: 800, fontSize: 14, textDecoration: 'none' }}>← المساحة الحرة</Link>
        {kindNow && (
          <div role="group" aria-label="وضع القراءة" style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: '#8A7A84' }}>وضع القراءة:</span>
            <button type="button" aria-pressed={theme.big} onClick={() => toggleTheme('big')} style={TOOL_BTN(theme.big)}>خط أكبر</button>
            <button type="button" aria-pressed={theme.dark} onClick={() => toggleTheme('dark')} style={TOOL_BTN(theme.dark)}>ليلي</button>
          </div>
        )}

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
        {kindNow && served === 'ar' && <QuizBox key={slug} slug={slug} />}
        {kindNow && related.length > 0 && (
          <section aria-label="اقرأ بعدها" style={{ marginTop: 28 }}>
            <h2 style={{ fontSize: 18, color: PLUM, margin: '0 0 4px' }}>اقرأ بعدها</h2>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: '#8A7A84' }}>أحدث المواد من النوع نفسه.</p>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 }}>
              {related.map((r: any) => (
                <li key={r.slug} style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 12, padding: '12px 14px' }}>
                  <Link href={`/free/${r.slug}`} style={{ color: PLUM, fontWeight: 800, textDecoration: 'none' }}>{r.title}</Link>
                  <div style={{ fontSize: 12, color: '#8A7A84', marginTop: 4 }}>{KIND_LABEL[kindNow]}</div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </main>
  );
}
