'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
// P86-أ — «استبانة نهاية الخدمة» للطاقم: مجاميع الرضا والتوصية لكل خدمة (بلا إجابات فردية) + إصدار دعوات بروابط خاصة تُرسل يدويًا.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabase/client';
import PortalAdminTabs from '../../components/PortalAdminTabs';
import { SURVEY_QUESTIONS, SURVEY_SERVICES, SERVICE_NAME, SURVEY_LANGS, LANG_LABEL, K_SHOW, REC_K, SURVEY_TTL_DAYS, type SurveyService, type SurveyLang } from '../../../lib/survey/service-survey';

type Agg = { n: number; rec_n: number; rec_share: number | null; avg: Record<string, number | null>; avg_flags?: Record<string, boolean>; below_quorum: boolean; rec_below_quorum: boolean; q2: Record<string, number>; q7: Record<string, number> };
type Svc = Agg & { invites: number; answered: number; open: number; expired: number };
type Report = { ok: boolean; all: Agg; services: Record<SurveyService, Svc>; total_invites: number; total_answered: number; error?: string };

const Q_SHORT: Record<string, string> = { q1: 'الرضا العام', q3: 'التنظيم والتواصل', q4: 'سهولة الوصول والمنصة', q5: 'القيمة مقابل الوقت والجهد', q6: 'التوصية (متوسط 0–10)' };
const CORAL = '#D4614A', PLUM = '#3A1F36', SAND = '#D9A866';
const card: CSSProperties = { background: '#fff', border: '1px solid #EADBCB', borderRadius: 14, padding: '14px 16px' };
const th: CSSProperties = { textAlign: 'right', padding: '8px 10px', color: PLUM, fontWeight: 800, borderBottom: '2px solid #EADBCB', background: '#FBF4EE' };
const td: CSSProperties = { textAlign: 'right', padding: '8px 10px', borderBottom: '1px solid #F0E4D8' };
const flag = (on: boolean) => (on ? <span style={{ color: '#9A6B1F', fontWeight: 700, fontSize: 12 }}> · دون الحد ({K_SHOW})</span> : null);

export default function ServiceSurveyAdminPage() {
  const router = useRouter();
  const db = useMemo(() => supabase(), []);
  const [tok, setTok] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [service, setService] = useState<SurveyService>('program');
  const [refId, setRefId] = useState('');
  const [email, setEmail] = useState('');
  const [lang, setLang] = useState<SurveyLang>('ar');
  const [days, setDays] = useState(String(SURVEY_TTL_DAYS));
  const [made, setMade] = useState<{ url: string; expires_at: string; linked: boolean } | null>(null);

  const token = async () => { const { data } = await db.auth.getSession(); return data.session?.access_token || tok || ''; };

  async function load() {
    const t = await token();
    if (!t) { router.replace('/login?next=/admin/service-survey'); return; }
    setTok(t);
    const r = await fetch('/api/service-survey?report=1', { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.ok) { setErr(j?.error === 'forbidden' ? 'هذه الصفحة للطاقم المصرّح له فقط.' : 'تعذّر تحميل التقرير.'); return; }
    setReport(j);
  }
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function invite() {
    setBusy(true); setErr(''); setMade(null);
    const t = tok || (await token());
    const r = await fetch('/api/service-survey', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({ action: 'invite', service, ref_id: refId, email, lang, days: Number(days) }),
    });
    const j = await r.json().catch(() => null);
    setBusy(false);
    if (!r.ok || !j?.ok) { setErr(j?.error === 'bad_email' ? 'البريد غير صالح.' : 'تعذّر إصدار الرابط.'); return; }
    setMade({ url: `${typeof window !== 'undefined' ? window.location.origin : ''}${j.url}`, expires_at: j.expires_at, linked: j.linked_account });
    void load();
  }

  const all = report?.all;
  return (
    <main dir="rtl" style={{ minHeight: '100vh', background: '#FBF4EE', color: '#2A1626', padding: '18px 16px 60px', fontFamily: 'system-ui, sans-serif' }}>
      <PortalAdminTabs />
      <div style={{ maxWidth: 1100, margin: '0 auto', display: 'grid', gap: 14 }}>
        <header>
          <h1 style={{ margin: '6px 0 4px', fontSize: 24, color: PLUM }}>استبانة نهاية الخدمة</h1>
          <p style={{ margin: 0, color: '#6B5A66', fontSize: 14, lineHeight: 1.7 }}>
            سبعة أسئلة لكل خدمات أَثَر. العرض بالمجاميع فقط، ولا تظهر إجابة فردية في أي شاشة. الحدّ للعرض العام: متوسط الرضا بعد {K_SHOW} استجابات، ونسبة التوصية بعد {REC_K}. الطاقم يرى الأرقام كلها مع علامة «دون الحد».
          </p>
        </header>

        {err && <div role="alert" style={{ ...card, borderInlineStart: `5px solid ${CORAL}`, fontWeight: 700 }}>{err}</div>}

        {report && all && (
          <>
            <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
              <div style={card}><div style={{ color: '#6B5A66', fontSize: 13 }}>الدعوات الصادرة</div><div style={{ fontSize: 28, fontWeight: 900 }}>{report.total_invites}</div></div>
              <div style={card}><div style={{ color: '#6B5A66', fontSize: 13 }}>الإجابات</div><div style={{ fontSize: 28, fontWeight: 900 }}>{report.total_answered}</div></div>
              <div style={card}><div style={{ color: '#6B5A66', fontSize: 13 }}>نسبة الاستجابة</div><div style={{ fontSize: 28, fontWeight: 900 }}>{report.total_invites ? Math.round((report.total_answered / report.total_invites) * 100) : 0}%</div></div>
              <div style={card}><div style={{ color: '#6B5A66', fontSize: 13 }}>متوسط الرضا العام</div><div style={{ fontSize: 28, fontWeight: 900 }}>{all.avg.q1 ?? '—'}<span style={{ fontSize: 14 }}> / 5</span>{flag(all.below_quorum)}</div></div>
              <div style={card}><div style={{ color: '#6B5A66', fontSize: 13 }}>نسبة التوصية</div><div style={{ fontSize: 28, fontWeight: 900 }}>{all.rec_share !== null ? `${all.rec_share}%` : '—'}{all.rec_below_quorum && <span style={{ fontSize: 12, color: '#9A6B1F' }}> · دون الحد ({REC_K})</span>}</div></div>
            </section>

            <section style={{ ...card, overflowX: 'auto' }}>
              <h2 style={{ margin: '0 0 10px', fontSize: 16, color: PLUM }}>حسب الخدمة</h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead><tr>
                  <th style={th}>الخدمة</th><th style={th}>دعوات</th><th style={th}>أُجيبت</th><th style={th}>مفتوحة</th><th style={th}>منتهية</th><th style={th}>متوسط الرضا</th><th style={th}>التوصية</th>
                </tr></thead>
                <tbody>
                  {SURVEY_SERVICES.map((s) => { const r = report.services[s]; return (
                    <tr key={s}>
                      <td style={td}><b>{SERVICE_NAME[s].ar}</b></td>
                      <td style={td}>{r.invites}</td><td style={td}>{r.answered}</td><td style={td}>{r.open}</td><td style={td}>{r.expired}</td>
                      <td style={td}>{r.avg.q1 ?? '—'}{flag(r.below_quorum)}</td>
                      <td style={td}>{r.rec_share !== null ? `${r.rec_share}%` : '—'}{r.rec_below_quorum && r.rec_n > 0 && <span style={{ color: '#9A6B1F', fontSize: 12 }}> · دون الحد ({REC_K})</span>}</td>
                    </tr>); })}
                </tbody>
              </table>
            </section>

            <section style={{ ...card, overflowX: 'auto' }}>
              <h2 style={{ margin: '0 0 10px', fontSize: 16, color: PLUM }}>المتوسطات لكل سؤال (كل الخدمات)</h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead><tr><th style={th}>السؤال</th><th style={th}>المتوسط</th><th style={th}>عدد</th></tr></thead>
                <tbody>
                  {(['q1', 'q3', 'q4', 'q5', 'q6'] as const).map((k) => (
                    <tr key={k}><td style={td}>{Q_SHORT[k]}</td><td style={td}>{all.avg[k] ?? '—'}{flag(k === 'q6' ? all.rec_below_quorum : all.below_quorum)}</td><td style={td}>{k === 'q6' ? all.rec_n : all.n}</td></tr>
                  ))}
                  <tr><td style={td}>هل حقّقت الخدمة هدفك؟ (نعم / إلى حد ما / لا)</td><td style={td} colSpan={2}>{all.q2.yes} / {all.q2.partly} / {all.q2.no}</td></tr>
                  <tr><td style={td}>ما نطوّره أولاً (عدد الاختيارات)</td><td style={td} colSpan={2} dir="ltr">{Object.entries(all.q7).map(([k, v]) => `${k}: ${v}`).join(' · ') || '—'}</td></tr>
                </tbody>
              </table>
            </section>
          </>
        )}

        <section style={card}>
          <h2 style={{ margin: '0 0 8px', fontSize: 16, color: PLUM }}>إصدار رابط استبانة</h2>
          <p style={{ margin: '0 0 10px', color: '#6B5A66', fontSize: 13, lineHeight: 1.7 }}>
            الرابط يُعرض مرة واحدة فقط، وتُرسله أنت يدويًا من بريدك. النظام لا يرسل شيئًا. الرابط لصاحبه فقط، وصلاحيته {SURVEY_TTL_DAYS} يومًا افتراضيًا.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>الخدمة
              <select value={service} onChange={(e) => setService(e.target.value as SurveyService)} style={{ padding: 8, borderRadius: 8, border: '1px solid #D9C7B8' }}>
                {SURVEY_SERVICES.map((s) => <option key={s} value={s}>{SERVICE_NAME[s].ar}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>معرّف المرجع (اختياري)
              <input value={refId} onChange={(e) => setRefId(e.target.value)} placeholder="مثال: FR-A1" dir="ltr" style={{ padding: 8, borderRadius: 8, border: '1px solid #D9C7B8' }} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>بريد المستفيد (يربط بحسابه داخليًا)
              <input value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" type="email" style={{ padding: 8, borderRadius: 8, border: '1px solid #D9C7B8' }} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>لغة الصفحة الافتراضية
              <select value={lang} onChange={(e) => setLang(e.target.value as SurveyLang)} style={{ padding: 8, borderRadius: 8, border: '1px solid #D9C7B8' }}>
                {SURVEY_LANGS.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>الصلاحية (أيام)
              <input value={days} onChange={(e) => setDays(e.target.value)} dir="ltr" inputMode="numeric" style={{ padding: 8, borderRadius: 8, border: '1px solid #D9C7B8' }} />
            </label>
          </div>
          <div style={{ marginTop: 12 }}>
            <button type="button" onClick={() => void invite()} disabled={busy}
              style={{ background: CORAL, color: '#fff', border: 0, borderRadius: 10, padding: '10px 18px', fontWeight: 800, cursor: busy ? 'wait' : 'pointer' }}>
              {busy ? '…' : 'إصدار الرابط'}
            </button>
          </div>
          {made && (
            <div style={{ marginTop: 12, display: 'grid', gap: 6 }}>
              <div style={{ fontWeight: 800, color: PLUM }}>الرابط (انسخه الآن):</div>
              <input readOnly value={made.url} onFocus={(e) => e.currentTarget.select()} dir="ltr" style={{ padding: 10, borderRadius: 8, border: `1px solid ${SAND}`, fontFamily: 'monospace' }} />
              <div style={{ fontSize: 12, color: '#6B5A66' }}>
                تنتهي: {new Date(made.expires_at).toLocaleString('ar-SA-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' })} · {made.linked ? 'مرتبط بحساب المستفيد' : 'بلا حساب مرتبط (لم يُعثر على البريد)'}
              </div>
            </div>
          )}
        </section>

        <section style={{ ...card, fontSize: 13, color: '#6B5A66', lineHeight: 1.8 }}>
          الأسئلة السبعة: {SURVEY_QUESTIONS.map((q, i) => `${i + 1}) ${q.text.ar}`).join(' ')}
        </section>
      </div>
    </main>
  );
}
