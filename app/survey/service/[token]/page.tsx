'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
// P86-أ — «استبانة نهاية الخدمة»: صفحة الإجابة بالرابط الخاص (شاشة واحدة، ست لغات، تخطٍّ دون أثر).
import { useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'next/navigation';
import {
  SURVEY_LANGS, LANG_LABEL, SURVEY_QUESTIONS, UI, SERVICE_NAME, cleanLang, isRtl,
  type SurveyLang, type SurveyService, type QKey,
} from '../../../../lib/survey/service-survey';

type Invite = { service: SurveyService; lang: SurveyLang; expired: boolean; answered: boolean };
type Draft = Partial<Record<QKey, number | string>> & { q7_note?: string };

const PAPER = '#FBF4EE', PLUM = '#3A1F36', CORAL = '#D4614A', SAND = '#D9A866', INK = '#2A1626';

export default function ServiceSurveyPage() {
  const params = useParams<{ token: string }>();
  const token = String(params?.token || '');
  const [lang, setLang] = useState<SurveyLang | null>(null);
  const [queryLang, setQueryLang] = useState<string | null>(null);
  const [invite, setInvite] = useState<Invite | null | 'invalid'>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [state, setState] = useState<'form' | 'sending' | 'done' | 'skipped' | 'error'>('form');
  const [err, setErr] = useState<string>('');
  const [missing, setMissing] = useState(false);

  // اللغة: من الرابط أولًا، ثم لغة المتصفح، ثم لغة الدعوة — تُحدَّد بعد التركيب فقط (بلا أخطاء هيدريشن)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('lang');
    setQueryLang(q);
    setLang(cleanLang(q || navigator.language, 'ar'));
  }, []);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    fetch(`/api/service-survey?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (r) => { const j = await r.json().catch(() => null); if (!alive) return; setInvite(r.ok && j?.ok ? j : 'invalid'); })
      .catch(() => alive && setInvite('invalid'));
    return () => { alive = false; };
  }, [token]);

  // بعد تحميل الدعوة: رابط ?lang= يغلب، ثم لغة الدعوة التي حدّدها الطاقم (والمشارك يبدّل بالأزرار)
  useEffect(() => {
    if (invite && invite !== 'invalid') setLang(cleanLang(queryLang || invite.lang));
  }, [invite, queryLang]);

  const L: SurveyLang = lang || 'ar';
  const T = UI[L];
  const dir = isRtl(L) ? 'rtl' : 'ltr';
  const align = isRtl(L) ? 'right' : 'left';

  const set = (k: QKey | 'q7_note', v: number | string) => setDraft((d) => ({ ...d, [k]: v }));
  const complete = SURVEY_QUESTIONS.every((q) => draft[q.key] !== undefined && draft[q.key] !== '');

  async function submit() {
    if (!complete) { setMissing(true); return; }
    setState('sending'); setErr('');
    const { q7_note, ...answers } = draft;
    const res = await fetch('/api/service-survey', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, lang: L, answers: { ...answers, q7_note: q7_note || '' } }),
    }).catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    if (res?.ok && j?.ok) { setState('done'); return; }
    if (j?.error === 'answered') { setInvite((i) => (i && i !== 'invalid' ? { ...i, answered: true } : i)); setState('form'); return; }
    setErr(T.error); setState('form');
  }

  const shell = (children: ReactNode) => (
    <main dir={dir} lang={L} style={{ minHeight: '100vh', background: PAPER, color: INK, fontFamily: 'system-ui, sans-serif', padding: '24px 16px 60px' }}>
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 14 }}>
          {SURVEY_LANGS.map((l) => (
            <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={L === l}
              style={{ border: `1px solid ${L === l ? CORAL : '#D9C7B8'}`, background: L === l ? CORAL : 'transparent', color: L === l ? '#fff' : PLUM, borderRadius: 999, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
              {LANG_LABEL[l]}
            </button>
          ))}
        </div>
        {children}
      </div>
    </main>
  );

  const card = (children: ReactNode) => (
    <div style={{ background: '#fff', border: '1px solid #EADBCB', borderInlineStart: `5px solid ${CORAL}`, borderRadius: 14, padding: '20px 18px', textAlign: align }}>{children}</div>
  );

  if (!lang || invite === null) return shell(card(<p style={{ margin: 0, color: PLUM }}>…</p>));
  if (invite === 'invalid') return shell(card(<p style={{ margin: 0, fontWeight: 700 }}>{UI[L].invalid}</p>));
  if (invite.expired) return shell(card(<p style={{ margin: 0, fontWeight: 700 }}>{T.expired}</p>));
  if (invite.answered && state !== 'done') return shell(card(<p style={{ margin: 0, fontWeight: 700 }}>{T.answered}</p>));
  if (state === 'done') return shell(card(<p style={{ margin: 0, fontWeight: 700, color: PLUM }}>{T.thanks}</p>));
  if (state === 'skipped') return shell(card(<p style={{ margin: 0, fontWeight: 700 }}>{T.skipped}</p>));

  const sName = SERVICE_NAME[invite.service]?.[L] || '';
  const optBtn = (on: boolean): React.CSSProperties => ({
    flex: '1 1 0', minWidth: 44, minHeight: 44, borderRadius: 10, cursor: 'pointer', fontWeight: 800, fontSize: 15,
    border: `1px solid ${on ? PLUM : '#D9C7B8'}`, background: on ? PLUM : '#FFFDFB', color: on ? '#fff' : PLUM,
  });

  return shell(
    <>
      <header style={{ textAlign: align, marginBottom: 14 }}>
        <div style={{ color: CORAL, fontWeight: 800, fontSize: 13 }}>{T.service}: {sName}</div>
        <h1 style={{ margin: '4px 0 6px', fontSize: 24, color: PLUM }}>{T.title}</h1>
        <p style={{ margin: 0, color: '#6B5A66', fontSize: 14, lineHeight: 1.7 }}>{T.intro}</p>
        <p style={{ margin: '8px 0 0', color: '#8A7A84', fontSize: 12, lineHeight: 1.6 }}>{T.anon}</p>
      </header>

      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} style={{ display: 'grid', gap: 12 }}>
        {SURVEY_QUESTIONS.map((q, i) => (
          <fieldset key={q.key} style={{ background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '14px 14px 12px', margin: 0, textAlign: align }}>
            <legend style={{ padding: '0 4px', fontWeight: 800, color: PLUM, fontSize: 15 }}>{i + 1}. {q.text[L]}</legend>

            {q.kind === 'scale5' && (
              <>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" aria-pressed={draft[q.key] === n} onClick={() => set(q.key, n)} style={optBtn(draft[q.key] === n)}>{n}</button>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: '#8A7A84' }}>
                  <span>{q.low?.[L]}</span><span>{q.high?.[L]}</span>
                </div>
              </>
            )}

            {q.kind === 'scale10' && (
              <>
                <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                  {Array.from({ length: 11 }, (_, n) => n).map((n) => (
                    <button key={n} type="button" aria-pressed={draft[q.key] === n} onClick={() => set(q.key, n)} style={{ ...optBtn(draft[q.key] === n), flex: '1 1 0', minWidth: 30, minHeight: 40, fontSize: 14 }}>{n}</button>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: '#8A7A84' }}>
                  <span>{q.low?.[L]}</span><span>{q.high?.[L]}</span>
                </div>
              </>
            )}

            {(q.kind === 'choice' || q.kind === 'choice_note') && (
              <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
                {(q.options || []).map((o) => (
                  <button key={o.v} type="button" aria-pressed={draft[q.key] === o.v} onClick={() => set(q.key, o.v)}
                    style={{ ...optBtn(draft[q.key] === o.v), flex: 'none', textAlign: align, padding: '10px 12px', fontWeight: 700 }}>{o.label[L]}</button>
                ))}
                {q.kind === 'choice_note' && (
                  <label style={{ display: 'grid', gap: 4, marginTop: 4, fontSize: 13, color: PLUM }}>
                    {T.note}
                    <textarea maxLength={300} rows={3} value={draft.q7_note || ''} onChange={(e) => set('q7_note', e.target.value)}
                      style={{ border: '1px solid #D9C7B8', borderRadius: 10, padding: 10, fontFamily: 'inherit', fontSize: 14, background: '#FFFDFB', color: INK, direction: dir }} />
                  </label>
                )}
              </div>
            )}
          </fieldset>
        ))}

        {(missing && !complete) && <p role="alert" style={{ margin: 0, color: '#9A3B2C', fontWeight: 700, textAlign: align }}>{T.incomplete}</p>}
        {err && <p role="alert" style={{ margin: 0, color: '#9A3B2C', fontWeight: 700, textAlign: align }}>{err}</p>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setState('skipped')} style={{ background: 'transparent', border: 0, color: '#8A7A84', fontWeight: 700, cursor: 'pointer', padding: '10px 4px', fontSize: 14 }}>{T.skip}</button>
          <button type="submit" disabled={state === 'sending'}
            style={{ background: `linear-gradient(135deg, ${CORAL}, ${SAND})`, color: '#fff', border: 0, borderRadius: 12, padding: '12px 26px', fontWeight: 900, fontSize: 16, cursor: state === 'sending' ? 'wait' : 'pointer', minWidth: 140 }}>
            {T.submit}
          </button>
        </div>
      </form>
    </>,
  );
}
