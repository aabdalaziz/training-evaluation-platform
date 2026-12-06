'use client';
// P86-ب/د/هـ — «المساحة الحرة»: خلاصة موحّدة للمقالات والدروس وملخصات الكتب المنشورة، مرتبة بأحدث نشر.
// تقدّم القارئ محلي في متصفحه (بلا تسجيل ولا تخزين على الخادم)، ومسار «ابدأ من هنا» يرتب المواد الأحدث.
import { useEffect, useState } from 'react';
import Link from 'next/link';

type Kind = 'article' | 'lesson' | 'book';
type Feed = { kind: Kind; slug: string; title: string; subtitle?: string; snippet: string; speak: string; meta: string; published_at: string | null };

const PAPER = '#FBF4EE', PLUM = '#3A1F36', CORAL = '#D4614A', INK = '#2A1626', MUTED = '#6B5A66', FAINT = '#8A7A84';
const KIND: Record<Kind, { label: string; color: string; bg: string }> = {
  article: { label: 'مقال الأسبوع', color: CORAL, bg: '#FBE7E1' },
  lesson: { label: 'ركن درس 2 دقيقة', color: PLUM, bg: '#EDE3EB' },
  book: { label: 'ملخص كتاب', color: '#8A5A12', bg: '#F7EBD3' },
};
const PATH_ORDER: Kind[] = ['lesson', 'book', 'article'];
const READ_KEY = 'athar-free-read';
const BTN = { background: 'transparent', color: PLUM, border: '1px solid #D9C7B8', borderRadius: 10, padding: '5px 12px', fontWeight: 800, cursor: 'pointer', fontSize: 12, textDecoration: 'none', display: 'inline-block', fontFamily: 'inherit' } as const;
/* استماع مختصر على البطاقة: يقرأ نص المادة كاملاً، ويستعمل الصوت الذي اختاره القارئ في مكوّن الاستماع */
let stopActive: (() => void) | null = null;
function CardListen({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  const [on, setOn] = useState(false);
  useEffect(() => { setOk(typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'); }, []);
  if (!ok || !text) return null;
  const stop = () => { try { window.speechSynthesis.cancel(); } catch { /* ignore */ } setOn(false); if (stopActive === stop) stopActive = null; };
  const play = () => {
    stopActive?.();
    const synth = window.speechSynthesis;
    synth.cancel();
    let voice: SpeechSynthesisVoice | undefined;
    try {
      const saved = window.localStorage.getItem('athar-voice-ar');
      voice = saved ? synth.getVoices().find((v) => v.name === saved) : undefined;
    } catch { /* تخزين غير متاح */ }
    const parts = text.split(/\n+|(?<=[.!?؟])\s+/).map((x) => x.trim()).filter(Boolean);
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = 'ar-SA';
      if (voice) u.voice = voice;
      if (i === parts.length - 1) { u.onend = () => { setOn(false); if (stopActive === stop) stopActive = null; }; u.onerror = () => setOn(false); }
      synth.speak(u);
    });
    stopActive = stop;
    setOn(true);
  };
  return <button type="button" onClick={on ? stop : play} aria-pressed={on} style={BTN}>{on ? 'إيقاف' : 'استمع'}</button>;
}

const snip = (t: string, n = 160) => (t.length > n ? t.slice(0, n).trimEnd() + '…' : t);
const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeZone: 'Asia/Riyadh' }) : '');

export default function FreeSpacePage() {
  const [feed, setFeed] = useState<Feed[] | null>(null);
  const [err, setErr] = useState(false);
  /* مشاركة: الأصل يُقرأ في المتصفح فقط، ونسخ الرابط يظهر تأكيداً مؤقتاً */
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  /* تقدّم القارئ: قائمة slugs المقروءة، محفوظة في متصفح الزائر فقط */
  const [read, setRead] = useState<string[]>([]);

  useEffect(() => { setOrigin(window.location.origin); }, []);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(READ_KEY) || '[]');
      if (Array.isArray(saved)) setRead(saved.filter((x) => typeof x === 'string'));
    } catch { /* تخزين غير متاح */ }
  }, []);
  useEffect(() => {
    let alive = true;
    const get = (u: string) => fetch(u, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    Promise.all([get('/api/free?list=1'), get('/api/free?list=1&kind=lesson'), get('/api/free?list=1&kind=book')]).then(([a, l, b]) => {
      if (!alive) return;
      if (!a?.ok) { setErr(true); return; }
      const items: Feed[] = [];
      for (const it of (a.items || []) as any[]) {
        items.push({ kind: 'article', slug: it.slug, title: it.title, snippet: snip((it.body || []).join(' ')), speak: [it.title, ...(it.body || [])].join('\n'), meta: it.rights_label || '', published_at: it.published_at });
      }
      if (l?.ok && l.items?.[0]) {
        const it = l.items[0];
        items.push({ kind: 'lesson', slug: it.slug, title: it.title, snippet: it.goal || '', speak: [it.title, it.goal, ...(it.paragraphs || []), it.practice].filter(Boolean).join('\n'), meta: `نحو ${it.minutes} دقيقة`, published_at: it.published_at });
      }
      if (b?.ok && b.items?.[0]) {
        const it = b.items[0];
        items.push({ kind: 'book', slug: it.slug, title: it.title, subtitle: it.author, snippet: snip(it.why || ''), speak: [it.title, it.why, ...(it.points || []), it.takeaway].filter(Boolean).join('\n'), meta: `نحو ${it.minutes} دقائق`, published_at: it.published_at });
      }
      items.sort((x, y) => (Date.parse(y.published_at || '') || 0) - (Date.parse(x.published_at || '') || 0));
      setFeed(items);
    });
    return () => { alive = false; };
  }, []);

  const urlOf = (slug: string) => `${origin}/free/${slug}`;
  async function copyLink(slug: string) {
    const u = urlOf(slug);
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('انسخ الرابط', u); }
    setCopied(slug);
    setTimeout(() => setCopied((c) => (c === slug ? null : c)), 2000);
  }
  function toggleRead(slug: string) {
    setRead((prev) => {
      const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug];
      try { window.localStorage.setItem(READ_KEY, JSON.stringify(next)); } catch { /* تخزين غير متاح */ }
      return next;
    });
  }

  const total = feed?.length || 0;
  const doneCount = (feed || []).filter((it) => read.includes(it.slug)).length;
  // مسار «ابدأ من هنا»: أحدث درس، ثم أحدث ملخص كتاب، ثم أحدث مقال (ما وُجد فقط)
  const path = PATH_ORDER.map((k) => (feed || []).find((it) => it.kind === k)).filter((x): x is Feed => Boolean(x));

  return (
    <main dir="rtl" lang="ar" style={{ minHeight: '100vh', background: PAPER, color: INK, fontFamily: 'system-ui, sans-serif', padding: '32px 16px 60px' }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <header style={{ marginBottom: 16 }}>
          <h1 style={{ margin: '4px 0 6px', fontSize: 28, color: PLUM }}>المساحة الحرة</h1>
          <p style={{ margin: 0, color: MUTED, fontSize: 14, lineHeight: 1.8 }}>
            مقالات ودروس وملخصات كتب من فريق أَثَر، تُنشر بعد مراجعة بشرية، ولكل مادة مصدرها وحالة حقوقها.
          </p>
          <a href="/free/feed" style={{ ...BTN, marginTop: 10 }}>اشترك عبر RSS</a>
        </header>

        {err && <p role="alert" style={{ color: '#9A3B2C', fontWeight: 700 }}>تعذّر تحميل المحتوى الآن، حاول لاحقاً.</p>}
        {!err && feed === null && <p style={{ color: PLUM }}>…</p>}

        {feed && total > 0 && (
          <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '12px 16px', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 800, color: PLUM, fontSize: 14 }}>قرأت {doneCount} من {total}</span>
            <div aria-hidden="true" style={{ flex: 1, minWidth: 120, height: 8, background: '#F0E4D8', borderRadius: 999, overflow: 'hidden' }}>
              <div style={{ width: `${total ? Math.round((doneCount / total) * 100) : 0}%`, height: '100%', background: CORAL }} />
            </div>
            <span style={{ fontSize: 12, color: FAINT }}>يُحفظ تقدّمك في هذا المتصفح فقط</span>
          </div>
        )}

        {path.length > 0 && (
          <section aria-label="ابدأ من هنا" style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '14px 16px', marginBottom: 16 }}>
            <div style={{ fontWeight: 900, color: PLUM, fontSize: 16 }}>ابدأ من هنا</div>
            <p style={{ margin: '4px 0 10px', fontSize: 13, color: MUTED, lineHeight: 1.8 }}>مسار مقترح من ثلاث خطوات قصيرة: درس، ثم ملخص كتاب، ثم مقال.</p>
            <ol style={{ margin: 0, paddingInlineStart: 22, display: 'grid', gap: 6 }}>
              {path.map((it) => (
                <li key={`path-${it.kind}-${it.slug}`} style={{ fontSize: 14 }}>
                  <span style={{ color: KIND[it.kind].color, fontWeight: 800 }}>{KIND[it.kind].label}: </span>
                  <Link href={`/free/${it.slug}`} style={{ color: PLUM, fontWeight: 800, textDecoration: 'none' }}>{it.title}</Link>
                  {read.includes(it.slug) && <span style={{ marginInlineStart: 6, color: '#2E7D6B', fontSize: 12, fontWeight: 800 }}>✓ قرأتها</span>}
                </li>
              ))}
            </ol>
          </section>
        )}

        {feed && feed.length === 0 && (
          <div style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '18px 16px', textAlign: 'justify' }}>
            لا توجد مواد منشورة بعد. تُنشر المادة بعد مراجعتها من طاقم أَثَر.
          </div>
        )}

        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 12 }}>
          {(feed || []).map((it) => {
            const k = KIND[it.kind];
            const isRead = read.includes(it.slug);
            return (
              <li key={`${it.kind}-${it.slug}`} style={{ background: '#fff', border: '1px solid #EADBCB', borderInlineStart: `5px solid ${k.color}`, borderRadius: 14, padding: '16px 18px', opacity: isRead ? 0.78 : 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ background: k.bg, color: k.color, borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 800 }}>{k.label}</span>
                  <span style={{ fontSize: 12, color: FAINT }}>{it.meta}</span>
                </div>
                <Link href={`/free/${it.slug}`} style={{ display: 'block', marginTop: 8, color: PLUM, fontWeight: 900, fontSize: 19, textDecoration: 'none' }}>{it.title}</Link>
                {it.subtitle && <div style={{ marginTop: 2, fontSize: 13, color: MUTED }}>{it.subtitle}</div>}
                {it.snippet && <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.8, color: MUTED, textAlign: 'justify' }}>{it.snippet}</p>}
                <div style={{ marginTop: 8, fontSize: 12, color: FAINT }}>{dateOf(it.published_at)}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => toggleRead(it.slug)} aria-pressed={isRead} style={{ ...BTN, ...(isRead ? { background: '#E6F3EF', color: '#2E7D6B', borderColor: '#BFE0D6' } : {}) }}>
                    {isRead ? '✓ قرأتها' : 'وضع علامة قرأتها'}
                  </button>
                  <CardListen text={it.speak} />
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
