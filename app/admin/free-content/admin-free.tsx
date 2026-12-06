'use client';
// P86-ب — لوحة «المساحة الحرة» للطاقم: كتابة مقال الأسبوع، إرساله، مراجعته من شخص آخر، ونشره أو إرجاعه بسبب.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import FreeListen from '../../components/FreeListen';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabase/client';
import PortalAdminTabs from '../../components/PortalAdminTabs';
import { RIGHTS, RIGHTS_AR, STATUS_AR, TITLE_MAX, BODY_MAX, SOURCE_MAX, RETURN_MIN, type Rights, type FreeStatus } from '../../../lib/free/content';
import { QUIZ_Q_MAX, QUIZ_OPT_MAX, QUIZ_EXPL_MAX } from '../../../lib/free/quiz';
import { wordCount, LESSON_TITLE_MAX, LESSON_GOAL_MAX, LESSON_WORDS_MIN, LESSON_WORDS_MAX, LESSON_PRACTICE_MAX, LESSON_SOURCE_MAX } from '../../../lib/free/lesson';
import { BOOK_TITLE_MAX, BOOK_AUTHOR_MAX, BOOK_PUBLISHER_MAX, BOOK_YEAR_MIN, BOOK_YEAR_MAX, BOOK_WHY_MIN, BOOK_WHY_MAX, BOOK_POINTS_MIN, BOOK_POINTS_MAX, BOOK_POINT_MIN, BOOK_POINT_MAX, BOOK_TAKEAWAY_MAX, BOOK_FOR_MAX, BOOK_TOTAL_MIN, BOOK_TOTAL_MAX, BOOK_SOURCE_MAX } from '../../../lib/free/book';

type TrInfo = { title: string | null; body: string | null; source: string | null; status: 'none' | 'draft' | 'approved'; mine: boolean; reviewed_by_me: boolean };
type Row = { kind?: 'article' | 'lesson' | 'book'; goal?: string | null; practice?: string | null; book?: { author: string; publisher: string | null; year: number | null; why: string; points: string[]; takeaway: string; for_whom: string } | null; id: string; slug: string; title: string; body: string; rights: Rights; source: string; status: FreeStatus; return_note: string | null; quiz?: QuizShape; published_at: string | null; updated_at: string; mine: boolean; reviewed_by_me: boolean; translations: { en: TrInfo; fr: TrInfo }; audio: Record<'ar' | 'en' | 'fr', { status: 'none' | 'approved'; approved_by_me: boolean }> };
const TR_LABEL: Record<TrInfo['status'], string> = { none: 'لا توجد ترجمة', draft: 'مسودة بانتظار مراجعة مستقلة', approved: 'معتمدة للعرض' };
const LANG_NAME: Record<'en' | 'fr', string> = { en: 'الإنجليزية', fr: 'الفرنسية' };
const CORAL = '#D4614A', PLUM = '#3A1F36';
const card: CSSProperties = { background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '14px 16px' };
const input: CSSProperties = { padding: 8, borderRadius: 8, border: '1px solid #D9C7B8', fontFamily: 'inherit', fontSize: 14, width: '100%', boxSizing: 'border-box' };
const btn = (primary = false): CSSProperties => ({ background: primary ? CORAL : 'transparent', color: primary ? '#fff' : PLUM, border: primary ? 0 : '1px solid #D9C7B8', borderRadius: 10, padding: '7px 14px', fontWeight: 800, cursor: 'pointer', fontSize: 13 });
const ERR: Record<string, string> = {
  forbidden: 'ليس لديك صلاحية لهذا الإجراء.', not_draft: 'المقال ليس مسودة.', not_in_review: 'المقال ليس بانتظار المراجعة.',
  self_approval: 'لا يعتمد الكاتب مقاله. يحتاج مراجعاً آخر.', translator_self_approval: 'من ترجم النص لا يعتمد ترجمته.', not_tr_draft: 'الترجمة ليست مسودة بانتظار الاعتماد.', no_translator: 'لا توجد ترجمة لتعتمد.', archived: 'المقال مؤرشف.', bad_lang: 'لغة غير مدعومة.', translation_guard: 'رُفض اعتماد الترجمة: يجب أن يكون المراجع غير المُترجم وغير الكاتب.', rights_missing: 'حدّد حالة الحقوق أولاً.', source_missing: 'أضف المصدر أولاً.',
  return_note_required: `اكتب سبب الإرجاع (${RETURN_MIN} أحرف على الأقل).`, not_published: 'هذا الإجراء يتطلب مقالاً منشوراً.', state_changed: 'تغيّرت حالة المقال منذ فتحت الصفحة. حدّث الصفحة.',
  publish_guard: 'رُفض النشر: يلزم مراجع غير الكاتب.', text_not_approved: 'يلزم اعتماد الترجمة أولاً.', already_approved: 'القراءة معتمدة بالفعل.', author_self_approval: 'الكاتب لا يعتمد قراءته. يعتمدها مراجع آخر.', audio_guard: 'رُفض الاعتماد: يلزم مراجع.', sign_in: 'سجّل الدخول أولاً.',
};

type QuizShape = { questions: { q: string; options: string[]; answer: number; explanation: string }[] } | null | undefined;
type QuizQ = { q: string; options: string[]; answer: number; explanation: string };
const blankQ = (): QuizQ => ({ q: '', options: ['', '', ''], answer: 0, explanation: '' });

/* P86-F: محرّر الاختبار القصير — ثلاثة أسئلة، لكل سؤال ثلاثة خيارات، إجابة صحيحة واحدة، وشرح */
function QuizEditor({ uid, initial, busy, onSave }: { uid: string; initial: QuizShape; busy: boolean; onSave: (quiz: { questions: QuizQ[] }) => void }) {
  const saved = Boolean(initial?.questions?.length === 3);
  const [qs, setQs] = useState<QuizQ[]>(() => (saved ? (initial as any).questions.map((x: QuizQ) => ({ ...x, options: [...x.options] })) : [blankQ(), blankQ(), blankQ()]));
  const set = (i: number, patch: Partial<QuizQ>) => setQs((prev) => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <details style={{ marginTop: 10 }}>
      <summary style={{ cursor: 'pointer', color: PLUM, fontWeight: 800, fontSize: 14 }}>الاختبار القصير {saved ? '(محفوظ)' : '(لم يُكتب بعد)'}</summary>
      <div style={{ display: 'grid', gap: 12, marginTop: 10 }}>
        {qs.map((x, i) => (
          <div key={i} style={{ border: '1px solid #EADBCB', borderRadius: 10, padding: 10, display: 'grid', gap: 6 }}>
            <b style={{ fontSize: 13 }}>السؤال {i + 1}</b>
            <input value={x.q} maxLength={QUIZ_Q_MAX} placeholder="نص السؤال" onChange={(e) => set(i, { q: e.target.value })} style={input} />
            {x.options.map((o, k) => (
              <label key={k} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <input type="radio" name={`quiz-${uid}-${i}`} checked={x.answer === k} onChange={() => set(i, { answer: k })} aria-label={`الإجابة الصحيحة: الخيار ${k + 1}`} />
                <input value={o} maxLength={QUIZ_OPT_MAX} placeholder={`الخيار ${k + 1}`} onChange={(e) => set(i, { options: x.options.map((y, m) => (m === k ? e.target.value : y)) })} style={{ ...input, flex: 1 }} />
              </label>
            ))}
            <textarea value={x.explanation} maxLength={QUIZ_EXPL_MAX} placeholder="شرح الإجابة الصحيحة" onChange={(e) => set(i, { explanation: e.target.value })} style={{ ...input, minHeight: 56 }} />
          </div>
        ))}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" disabled={busy} onClick={() => onSave({ questions: qs })} style={btn(true)}>حفظ الاختبار</button>
          <span style={{ fontSize: 12, color: '#8A7A84' }}>حدّد الإجابة الصحيحة بالدائرة. يُحفظ مع المسودة، ويظهر للقارئ بعد نشر المادة.</span>
        </div>
      </div>
    </details>
  );
}

export default function FreeContentAdminPage() {
  const router = useRouter();
  const db = useMemo(() => supabase(), []);
  const [tok, setTok] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [canWrite, setCanWrite] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [rights, setRights] = useState<Rights>('ours');
  const [source, setSource] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  /* P86-د: نموذج الدرس (منفصل عن المقال) */
  const [lTitle, setLTitle] = useState('');
  const [lGoal, setLGoal] = useState('');
  const [lBody, setLBody] = useState('');
  const [lPractice, setLPractice] = useState('');
  const [lRights, setLRights] = useState<Rights>('ours');
  const [lSource, setLSource] = useState('');
  /* P86-هـ: نموذج ملخص الكتاب (منفصل عن المقال والدرس) */
  const [bTitle, setBTitle] = useState('');
  const [bAuthor, setBAuthor] = useState('');
  const [bPublisher, setBPublisher] = useState('');
  const [bYear, setBYear] = useState('');
  const [bWhy, setBWhy] = useState('');
  const [bPoints, setBPoints] = useState<string[]>(['', '', '', '']);
  const [bTakeaway, setBTakeaway] = useState('');
  const [bFor, setBFor] = useState('');
  const [bRights, setBRights] = useState<Rights>('ours');
  const [bSource, setBSource] = useState('');
  const [trDraft, setTrDraft] = useState<Record<string, { title: string; body: string; source: string }>>({});
  const trKey = (id: string, lang: string) => `${id}:${lang}`;
  // تبويب اللغة المختار لكل مقال (افتراضياً العربية)
  const [langTab, setLangTab] = useState<Record<string, 'ar' | 'en' | 'fr'>>({});
  const tabOf = (id: string): 'ar' | 'en' | 'fr' => langTab[id] ?? 'ar';
  const pickTab = (id: string, L: 'ar' | 'en' | 'fr') => setLangTab((m) => ({ ...m, [id]: L }));
  const isArticle = (r: Row) => !r.kind || r.kind === 'article';
  const renderTabs = (r: Row) => {
    const sel = tabOf(r.id);
    const items = (['ar', 'en', 'fr'] as const).map((L) => {
      if (L === 'ar') return { L, name: 'العربية', state: STATUS_AR[r.status] };
      const t = r.translations[L];
      return { L, name: L === 'en' ? 'English' : 'Français', state: TR_LABEL[t.status] };
    });
    return (
      <div role="tablist" aria-label="اللغات" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
        {items.map(({ L, name, state }) => {
          const on = sel === L;
          const audioOk = r.audio[L].status === 'approved';
          return (
            <button key={L} type="button" role="tab" aria-selected={on} onClick={() => pickTab(r.id, L)}
              style={{ textAlign: 'start', background: on ? CORAL : '#fff', color: on ? '#fff' : PLUM, border: on ? 0 : '1px solid #D9C7B8', borderRadius: 10, padding: '6px 12px', cursor: 'pointer', fontSize: 12, lineHeight: 1.6 }}>
              <b style={{ fontSize: 13 }}>{name}</b>
              <span style={{ marginInlineStart: 6, opacity: on ? 0.95 : 0.8 }}>{state}{audioOk ? ' · الصوت معتمد' : ''}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const token = async () => { const { data } = await db.auth.getSession(); return data.session?.access_token || tok || ''; };

  async function load() {
    const t = await token();
    if (!t) { router.replace('/login?next=/admin/free-content'); return; }
    setTok(t);
    const r = await fetch('/api/free?staff=1', { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.ok) { setMsg({ kind: 'err', text: j?.error === 'forbidden' ? 'هذه الصفحة للطاقم المصرّح له فقط.' : 'تعذّر تحميل المقالات.' }); setRows([]); return; }
    setRows(j.items); setCanWrite(Boolean(j.can_write));
  }
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function call(payload: Record<string, unknown>, okText: string) {
    setBusy(true); setMsg(null);
    const t = tok || (await token());
    const r = await fetch('/api/free', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => null);
    setBusy(false);
    if (!r.ok || !j?.ok) {
      const e = j?.errors ? (j.errors as string[]).join(' · ') : (ERR[j?.error] || 'تعذّر تنفيذ الإجراء.');
      setMsg({ kind: 'err', text: e }); return false;
    }
    setMsg({ kind: 'ok', text: okText });
    await load();
    return true;
  }

  async function create() {
    const ok = await call({ action: 'create', title, body, rights, source }, 'حُفظت المسودة. أرسلها للمراجعة من القائمة أدناه.');
    if (ok) { setTitle(''); setBody(''); setSource(''); }
  }

  async function createLesson() {
    const ok = await call({ action: 'create', kind: 'lesson', title: lTitle, goal: lGoal, body: lBody, practice: lPractice, rights: lRights, source: lSource }, 'حُفظ الدرس مسودةً. أرسله للمراجعة من القائمة أدناه.');
    if (ok) { setLTitle(''); setLGoal(''); setLBody(''); setLPractice(''); setLSource(''); }
  }

  async function createBook() {
    const ok = await call({ action: 'create', kind: 'book', title: bTitle, author: bAuthor, publisher: bPublisher, year: bYear, why: bWhy, points: bPoints.map((p) => p.trim()).filter(Boolean), takeaway: bTakeaway, for_whom: bFor, rights: bRights, source: bSource }, 'حُفظ الملخص مسودةً. أرسله للمراجعة من القائمة أدناه.');
    if (ok) { setBTitle(''); setBAuthor(''); setBPublisher(''); setBYear(''); setBWhy(''); setBPoints(['', '', '', '']); setBTakeaway(''); setBFor(''); setBSource(''); }
  }
  const bookTotal = wordCount(bWhy) + bPoints.reduce((n, p) => n + wordCount(p), 0) + wordCount(bTakeaway);

  const sections: { s: FreeStatus; label: string }[] = [
    { s: 'review', label: 'بانتظار المراجعة' }, { s: 'draft', label: 'المسودات' }, { s: 'published', label: 'المنشورة' }, { s: 'archived', label: 'المؤرشفة' },
  ];

  return (
    <main dir="rtl" style={{ minHeight: '100vh', background: '#FBF4EE', color: '#2A1626', padding: '18px 16px 60px', fontFamily: 'system-ui, sans-serif' }}>
      <PortalAdminTabs />
      <div style={{ maxWidth: 1000, margin: '0 auto', display: 'grid', gap: 14 }}>
        <header>
          <h1 style={{ margin: '6px 0 4px', fontSize: 24, color: PLUM }}>المساحة الحرة — مقال الأسبوع</h1>
          <p style={{ margin: 0, color: '#6B5A66', fontSize: 14, lineHeight: 1.8 }}>
            لا يُنشر أي مقال إلا بعد أن يراجعه شخص غير كاتبه، وبعد تحديد حقوقه ومصدره. الكاتب لا يعتمد مقاله.
          </p>
        </header>

        {msg && <div role="alert" style={{ ...card, borderInlineStart: `5px solid ${msg.kind === 'ok' ? '#5EA8A0' : CORAL}`, fontWeight: 700 }}>{msg.text}</div>}

        {canWrite && (
          <section style={card}>
            <h2 style={{ margin: '0 0 10px', fontSize: 16, color: PLUM }}>مسودة جديدة</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>العنوان ({TITLE_MAX} حرفاً كحد أقصى)
                <input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} style={input} />
              </label>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>النص (بين فقرتين سطر فارغ، {BODY_MAX} حرفاً كحد أقصى)
                <textarea value={body} maxLength={BODY_MAX} rows={10} onChange={(e) => setBody(e.target.value)} style={{ ...input, lineHeight: 1.9 }} />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>حالة الحقوق
                  <select value={rights} onChange={(e) => setRights(e.target.value as Rights)} style={input}>
                    {RIGHTS.map((r) => <option key={r} value={r}>{RIGHTS_AR[r]}</option>)}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>المصدر أو الإشارة ({SOURCE_MAX} حرفاً كحد أقصى)
                  <input value={source} maxLength={SOURCE_MAX} onChange={(e) => setSource(e.target.value)} style={input} />
                </label>
              </div>
              <div><button type="button" disabled={busy} onClick={() => void create()} style={btn(true)}>حفظ كمسودة</button></div>
            </div>
          </section>
        )}

        {canWrite && (
          <section style={card} aria-label="درس جديد">
            <h2 style={{ margin: '0 0 6px', fontSize: 16, color: PLUM }}>درس جديد — ركن درس 2 دقيقة</h2>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: '#6B5A66', lineHeight: 1.8 }}>
              درس واحد أسبوعياً، يكتبه مدرّب ويعتمده شخص غير كاتبه. النص بين {LESSON_WORDS_MIN} و{LESSON_WORDS_MAX} كلمة، وفقراته مفصولة بسطر فارغ.
            </p>
            <div style={{ display: 'grid', gap: 10 }}>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>العنوان ({LESSON_TITLE_MAX} حرفاً كحد أقصى)
                <input value={lTitle} maxLength={LESSON_TITLE_MAX} onChange={(e) => setLTitle(e.target.value)} style={input} />
              </label>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>الهدف (جملة واحدة، {LESSON_GOAL_MAX} حرفاً كحد أقصى)
                <input value={lGoal} maxLength={LESSON_GOAL_MAX} onChange={(e) => setLGoal(e.target.value)} style={input} />
              </label>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}><span>النص (<span dir="ltr">{wordCount(lBody)}</span> كلمة)</span>
                <textarea value={lBody} rows={8} onChange={(e) => setLBody(e.target.value)} style={{ ...input, lineHeight: 1.9 }} />
              </label>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>الخطوة العملية (جملة واحدة، {LESSON_PRACTICE_MAX} حرفاً كحد أقصى)
                <input value={lPractice} maxLength={LESSON_PRACTICE_MAX} onChange={(e) => setLPractice(e.target.value)} style={input} />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>حالة الحقوق
                  <select value={lRights} onChange={(e) => setLRights(e.target.value as Rights)} style={input}>
                    {RIGHTS.map((x) => <option key={x} value={x}>{RIGHTS_AR[x]}</option>)}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>المصدر (إلزامي إن لم تكن الحقوق «محتوانا»، {LESSON_SOURCE_MAX} حرفاً كحد أقصى)
                  <input value={lSource} maxLength={LESSON_SOURCE_MAX} onChange={(e) => setLSource(e.target.value)} style={input} />
                </label>
              </div>
              <div><button type="button" disabled={busy} onClick={() => void createLesson()} style={btn(true)}>حفظ الدرس كمسودة</button></div>
            </div>
          </section>
        )}

        {canWrite && (
          <section style={card} aria-label="ملخص كتاب جديد">
            <h2 style={{ margin: '0 0 6px', fontSize: 16, color: PLUM }}>ملخص كتاب جديد</h2>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: '#6B5A66', lineHeight: 1.8 }}>
              ملخص لكتاب واحد: لماذا يستحق القراءة، ومن {BOOK_POINTS_MIN} إلى {BOOK_POINTS_MAX} أفكار، وخلاصة للتطبيق، ولمن يُوصى به. الإجمالي بين {BOOK_TOTAL_MIN} و{BOOK_TOTAL_MAX} كلمة. المصدر إلزامي إن لم تكن الحقوق «محتوانا».
            </p>
            <div style={{ display: 'grid', gap: 10 }}>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>عنوان الكتاب ({BOOK_TITLE_MAX} حرفاً كحد أقصى)
                <input value={bTitle} maxLength={BOOK_TITLE_MAX} onChange={(e) => setBTitle(e.target.value)} style={input} />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>اسم المؤلف ({BOOK_AUTHOR_MAX} حرفاً كحد أقصى)
                  <input value={bAuthor} maxLength={BOOK_AUTHOR_MAX} onChange={(e) => setBAuthor(e.target.value)} style={input} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>الناشر (اختياري، {BOOK_PUBLISHER_MAX} حرفاً)
                  <input value={bPublisher} maxLength={BOOK_PUBLISHER_MAX} onChange={(e) => setBPublisher(e.target.value)} style={input} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>سنة الإصدار (اختيارية، {BOOK_YEAR_MIN} إلى {BOOK_YEAR_MAX})
                  <input type="number" value={bYear} min={BOOK_YEAR_MIN} max={BOOK_YEAR_MAX} onChange={(e) => setBYear(e.target.value)} style={input} />
                </label>
              </div>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}><span>«لماذا يستحق القراءة» ({BOOK_WHY_MIN} إلى {BOOK_WHY_MAX} كلمة، الآن <span dir="ltr">{wordCount(bWhy)}</span>)</span>
                <textarea value={bWhy} rows={5} onChange={(e) => setBWhy(e.target.value)} style={{ ...input, lineHeight: 1.9 }} />
              </label>
              {bPoints.map((p, i) => (
                <label key={i} style={{ display: 'grid', gap: 4, fontSize: 13 }}><span>الفكرة {i + 1} ({BOOK_POINT_MIN} إلى {BOOK_POINT_MAX} كلمة، الآن <span dir="ltr">{wordCount(p)}</span>)</span>
                  <textarea value={p} rows={3} onChange={(e) => setBPoints(bPoints.map((x, j) => (j === i ? e.target.value : x)))} style={{ ...input, lineHeight: 1.9 }} />
                </label>
              ))}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {bPoints.length < BOOK_POINTS_MAX && <button type="button" onClick={() => setBPoints([...bPoints, ''])} style={btn()}>إضافة فكرة</button>}
                {bPoints.length > BOOK_POINTS_MIN && <button type="button" onClick={() => setBPoints(bPoints.slice(0, -1))} style={btn()}>حذف آخر فكرة</button>}
              </div>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>الخلاصة للتطبيق ({BOOK_TAKEAWAY_MAX} حرفاً كحد أقصى)
                <textarea value={bTakeaway} rows={2} maxLength={BOOK_TAKEAWAY_MAX} onChange={(e) => setBTakeaway(e.target.value)} style={{ ...input, lineHeight: 1.9 }} />
              </label>
              <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>لمن يُوصى به ({BOOK_FOR_MAX} حرفاً كحد أقصى)
                <input value={bFor} maxLength={BOOK_FOR_MAX} onChange={(e) => setBFor(e.target.value)} style={input} />
              </label>
              <p style={{ margin: 0, fontSize: 13, color: bookTotal >= BOOK_TOTAL_MIN && bookTotal <= BOOK_TOTAL_MAX ? '#2E7D6B' : '#8A7A84' }}>
                الإجمالي: <span dir="ltr">{bookTotal}</span> كلمة (المطلوب بين {BOOK_TOTAL_MIN} و{BOOK_TOTAL_MAX})
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>حالة الحقوق
                  <select value={bRights} onChange={(e) => setBRights(e.target.value as Rights)} style={input}>
                    {RIGHTS.map((x) => <option key={x} value={x}>{RIGHTS_AR[x]}</option>)}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>المصدر (إلزامي إن لم تكن الحقوق «محتوانا»، {BOOK_SOURCE_MAX} حرفاً كحد أقصى)
                  <input value={bSource} maxLength={BOOK_SOURCE_MAX} onChange={(e) => setBSource(e.target.value)} style={input} />
                </label>
              </div>
              <div><button type="button" disabled={busy} onClick={() => void createBook()} style={btn(true)}>حفظ الملخص كمسودة</button></div>
            </div>
          </section>
        )}

        {rows === null && <p style={{ color: PLUM }}>…</p>}

        {rows && sections.map(({ s, label }) => {
          const list = rows.filter((r) => r.status === s);
          return (
            <section key={s} style={card}>
              <h2 style={{ margin: '0 0 10px', fontSize: 16, color: PLUM }}>{label} <span style={{ color: '#8A7A84', fontSize: 13 }}>({list.length})</span></h2>
              {list.length === 0 && <p style={{ margin: 0, color: '#8A7A84', fontSize: 13 }}>لا شيء هنا.</p>}
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 }}>
                {list.map((r) => (
                  <li key={r.id} style={{ border: '1px solid #F0E4D8', borderRadius: 12, padding: '12px 14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <b style={{ color: PLUM }}>{r.kind === 'lesson' && <span style={{ fontSize: 12, color: CORAL, marginInlineEnd: 6 }}>درس 2 دقيقة ·</span>}{r.kind === 'book' && <span style={{ fontSize: 12, color: CORAL, marginInlineEnd: 6 }}>ملخص كتاب ·</span>}{r.title}</b>
                      <span style={{ fontSize: 12, color: '#8A7A84' }}>{STATUS_AR[r.status]} · {RIGHTS_AR[r.rights]} · {r.mine ? 'كتبتَه أنت' : 'كاتب آخر'}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#8A7A84', marginTop: 4 }}>المصدر: {r.source}</div>
                    {r.return_note && <div style={{ fontSize: 13, color: '#9A3B2C', marginTop: 6 }}>سبب الإرجاع: {r.return_note}</div>}
                    {r.kind === 'lesson' && r.goal && <p style={{ margin: '6px 0 0', fontSize: 13, color: PLUM }}><b>الهدف:</b> {r.goal}</p>}
                    {r.kind === 'book' && r.book && (
                      <div style={{ margin: '6px 0 0', fontSize: 13, color: PLUM, display: 'grid', gap: 4 }}>
                        <div><b>المؤلف:</b> {r.book.author}{r.book.publisher ? ` · ${r.book.publisher}` : ''}{r.book.year ? ` · ${r.book.year}` : ''}</div>
                        <div><b>لماذا يستحق القراءة:</b> {r.book.why}</div>
                        <ol style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.9 }}>{r.book.points.map((p, i) => <li key={i}>{p}</li>)}</ol>
                        <div><b>الخلاصة:</b> {r.book.takeaway}</div>
                        <div><b>لمن يُوصى به:</b> {r.book.for_whom}</div>
                      </div>
                    )}
                    {r.kind !== 'book' && <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.9, textAlign: 'justify', maxHeight: 96, overflow: 'hidden' }}>{r.body}</p>}
                    {r.kind === 'lesson' && r.practice && <p style={{ margin: '6px 0 0', fontSize: 13, color: PLUM }}><b>الخطوة العملية:</b> {r.practice}</p>}
                    {isArticle(r) && renderTabs(r)}

                    {isArticle(r) && r.status === 'published' && canWrite && (
                      <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
                        {(['ar', 'en', 'fr'] as const).filter((L) => L === tabOf(r.id)).map((L) => {
                          const a = r.audio[L];
                          const t = L === 'ar' ? null : r.translations[L];
                          const textOk = L === 'ar' || t?.status === 'approved';
                          const text = L === 'ar' ? [r.title, r.body].join('\n') : [t?.title ?? '', t?.body ?? ''].join('\n');
                          return (
                            <div key={L} style={{ border: '1px dashed #E3D2C2', borderRadius: 10, padding: '8px 12px', fontSize: 13, display: 'grid', gap: 6 }}>
                              <div>
                                <b style={{ color: PLUM }}>القراءة الصوتية ({L === 'ar' ? 'العربية' : LANG_NAME[L]})</b>
                                <span style={{ marginInlineStart: 8, color: a.status === 'approved' ? '#2E7D6B' : '#8A7A84' }}>
                                  {a.status === 'approved' ? 'معتمدة للعرض' : 'غير معتمدة، ولا تظهر للعامة'}
                                </span>
                              </div>
                              {textOk && <FreeListen text={text} lang={L} heading="استمع قبل الاعتماد" disclosure="قراءة بصوت المتصفح. الاعتماد يعني أنك استمعت إليها." showUnsupported />}
                              {!textOk && <div style={{ color: '#8A7A84' }}>تُعتمد القراءة بعد اعتماد ترجمة {LANG_NAME[L as 'en' | 'fr']}.</div>}
                              {textOk && a.status === 'none' && (
                                <div><button type="button" disabled={busy} onClick={() => void call({ action: 'approve_audio', id: r.id, lang: L }, 'اعتُمدت القراءة الصوتية للعرض.')} style={btn(true)}>اعتماد بعد الاستماع</button></div>
                              )}
                              {textOk && a.status === 'none' && <div style={{ color: '#8A7A84' }}>يعتمدها مراجع غير الكاتب وغير المترجم.</div>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {isArticle(r) && r.status !== 'archived' && tabOf(r.id) !== 'ar' && (
                      <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
                        {(['en', 'fr'] as const).filter((lang) => lang === tabOf(r.id)).map((lang) => {
                          const t = r.translations[lang];
                          const k = trKey(r.id, lang);
                          const d = trDraft[k] ?? { title: t.title || '', body: t.body || '', source: t.source || '' };
                          const canApprove = t.status === 'draft' && !t.mine && !r.mine;
                          return (
                            <details key={lang} open style={{ border: '1px dashed #E3D2C2', borderRadius: 10, padding: '8px 12px' }}>
                              <summary style={{ cursor: 'pointer', fontWeight: 800, color: PLUM, fontSize: 13 }}>
                                الترجمة إلى {LANG_NAME[lang]} · <span style={{ color: t.status === 'approved' ? '#2E7D6B' : '#8A7A84' }}>{TR_LABEL[t.status]}</span>
                              </summary>
                              <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                                {canWrite && (
                                  <>
                                    <input value={d.title} maxLength={TITLE_MAX} placeholder="العنوان" onChange={(e) => setTrDraft({ ...trDraft, [k]: { ...d, title: e.target.value } })} style={input} />
                                    <textarea value={d.body} maxLength={BODY_MAX} rows={6} placeholder="النص (فقرات مفصولة بسطر فارغ)" onChange={(e) => setTrDraft({ ...trDraft, [k]: { ...d, body: e.target.value } })} style={{ ...input, lineHeight: 1.9 }} />
                                    <input value={d.source} maxLength={SOURCE_MAX} placeholder="المصدر" onChange={(e) => setTrDraft({ ...trDraft, [k]: { ...d, source: e.target.value } })} style={input} />
                                    <div><button type="button" disabled={busy} onClick={() => void call({ action: 'translate', id: r.id, lang, title: d.title, body: d.body, source: d.source }, `حُفظت ترجمة ${LANG_NAME[lang]} كمسودة.`)} style={btn()}>حفظ الترجمة كمسودة</button></div>
                                  </>
                                )}
                                {canApprove && (
                                  <div><button type="button" disabled={busy} onClick={() => void call({ action: 'approve_translation', id: r.id, lang }, `اعتُمدت ترجمة ${LANG_NAME[lang]}.`)} style={btn(true)}>اعتماد الترجمة</button></div>
                                )}
                                {t.status === 'draft' && t.mine && <span style={{ fontSize: 12, color: '#8A7A84' }}>ترجمتَها أنت، ويعتمدها مراجع آخر.</span>}
                                {t.status === 'draft' && r.mine && !t.mine && <span style={{ fontSize: 12, color: '#8A7A84' }}>مقالك، ويعتمد الترجمة مراجع آخر.</span>}
                              </div>
                            </details>
                          );
                        })}
                      </div>
                    )}

                    {r.status === 'draft' && r.mine && (
                      <QuizEditor key={r.updated_at} uid={r.id} initial={r.quiz} busy={busy} onSave={(quiz) => void call({ action: 'update', id: r.id, quiz }, 'حُفظ الاختبار القصير.')} />
                    )}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
                      {r.status === 'draft' && r.mine && <button type="button" disabled={busy} onClick={() => void call({ action: 'submit', id: r.id }, 'أُرسلت للمراجعة.')} style={btn(true)}>إرسال للمراجعة</button>}
                      {r.status === 'review' && !r.mine && (
                        <>
                          <button type="button" disabled={busy} onClick={() => void call({ action: 'approve', id: r.id }, 'نُشر المقال.')} style={btn(true)}>اعتماد ونشر</button>
                          <input value={notes[r.id] || ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} placeholder={`سبب الإرجاع (${RETURN_MIN} أحرف)`} style={{ ...input, width: 260 }} />
                          <button type="button" disabled={busy} onClick={() => void call({ action: 'return', id: r.id, note: notes[r.id] || '' }, 'أُرجع إلى الكاتب بسبب.')} style={btn()}>إرجاع</button>
                        </>
                      )}
                      {r.status === 'review' && r.mine && <span style={{ fontSize: 13, color: '#8A7A84' }}>بانتظار مراجع غيرك.</span>}
                      {r.status === 'published' && <button type="button" disabled={busy} onClick={() => void call({ action: 'archive', id: r.id }, 'أُرشف المقال.')} style={btn()}>أرشفة</button>}
                      {r.status === 'published' && <a href={`/free/${r.slug}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: CORAL, fontWeight: 800 }}>فتح الصفحة العامة</a>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </main>
  );
}
