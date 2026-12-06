/**
 * موسوعة أثر — الصفحة العامة. تقرأ المداخل المنشورة فقط بمفتاح anon، وRLS يمنع غيرها.
 * العربية أولاً. الأبواب تُعرض بالترتيب، وتُخفى الأبواب الفارغة.
 */
import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import { publicEntry, sortPublic, type PublicEntry } from '../../lib/glossary/entry';

export const revalidate = 300;
export const metadata: Metadata = {
  title: 'موسوعة أثر',
  description: 'مصطلحات التعليم والتطوير والجودة، بتعريفات تشغيلية موثقة.',
};

const PAPER = '#FBF4EE', PLUM = '#3A1F36', INK = '#2A1626', MUTED = '#6B5A66';

async function loadPublished(): Promise<PublicEntry[]> {
  const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!URL_ || !ANON) return [];
  const db = createClient(URL_, ANON, { auth: { persistSession: false } });
  const { data, error } = await db
    .from('glossary_entries')
    .select('id, chapter_id, chapter_ar, term_ar, term_en, term_fr, acronym, operational_definition_ar')
    .eq('status', 'published')
    .limit(2000);
  if (error || !data) return [];
  return sortPublic((data as any[]).map(publicEntry).filter(Boolean) as PublicEntry[]);
}

export default async function GlossaryPage() {
  const items = await loadPublished();
  const chapters = new Map<number, { name: string; items: PublicEntry[] }>();
  for (const it of items) {
    const c = chapters.get(it.chapter_id) || { name: it.chapter_ar, items: [] };
    c.items.push(it);
    chapters.set(it.chapter_id, c);
  }

  return (
    <main dir="rtl" style={{ background: PAPER, color: INK, minHeight: '100vh', padding: '48px 20px', fontFamily: 'inherit' }}>
      <div style={{ maxWidth: 860, margin: '0 auto' }}>
        <h1 style={{ color: PLUM, fontSize: 32, fontWeight: 900, margin: 0 }}>موسوعة أثر</h1>
        <p style={{ color: MUTED, marginTop: 8, lineHeight: 1.8 }}>
          مصطلحات التعليم والتطوير والجودة، مع تعريفات تشغيلية. تُعرض هنا المداخل المعتمدة فقط.
        </p>

        {items.length === 0 ? (
          <p style={{ marginTop: 40, padding: 24, background: '#fff', borderRadius: 12, color: MUTED }}>
            لا توجد مداخل منشورة بعد.
          </p>
        ) : (
          <>
            <nav style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[...chapters.entries()].map(([id, c]) => (
                <a key={id} href={`#b${id}`} style={{ color: PLUM, fontSize: 13, border: '1px solid #D9C7B8', borderRadius: 999, padding: '4px 12px', textDecoration: 'none' }}>
                  {c.name}
                </a>
              ))}
            </nav>
            {[...chapters.entries()].map(([id, c]) => (
              <section key={id} id={`b${id}`} style={{ marginTop: 36 }}>
                <h2 style={{ color: PLUM, fontSize: 20, fontWeight: 800, borderBottom: '2px solid #D9C7B8', paddingBottom: 6 }}>{c.name}</h2>
                {c.items.map((t) => (
                  <article key={t.id} style={{ background: '#fff', border: '1px solid #EADBCD', borderRadius: 12, padding: '14px 16px', marginTop: 10 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
                      <strong style={{ fontSize: 17 }}>{t.term_ar}</strong>
                      {t.term_en && <span dir="ltr" style={{ color: MUTED, fontSize: 13 }}>{t.term_en}</span>}
                      {t.term_fr && <span dir="ltr" style={{ color: MUTED, fontSize: 13 }}>{t.term_fr}</span>}
                      {t.acronym && <span dir="ltr" style={{ color: PLUM, fontSize: 12, fontWeight: 700 }}>{t.acronym}</span>}
                    </div>
                    <p style={{ margin: '8px 0 0', lineHeight: 1.9 }}>{t.definition_ar}</p>
                  </article>
                ))}
              </section>
            ))}
          </>
        )}
      </div>
    </main>
  );
}
