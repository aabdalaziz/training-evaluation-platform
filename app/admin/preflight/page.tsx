'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/* P100-A5 */
/**
 * /admin/preflight — «فحص الإقلاع»: قبل انطلاق برنامج/مجموعة، شاشة واحدة تجيب «هل كلّ ما تعتمد عليه الطالبة صباح اليوم الأوّل يعمل؟»
 *  آليّ (الناس · مِعيار · الساعة · روابط التقييم · الحضور · البريد) + اختبار فعليّ لبريد الدخول + إقرارات يدويّة لما لا تراه القاعدة (SMTP · القالب · الحدّ · Redirect).
 *  الحكم: جاهز للإقلاع / جاهز بتحفّظ / لا تنطلق. ?program=<uuid> يفتح برنامجًا مباشرة.
 */
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../../../lib/supabase/client';
import { Icon } from '../../../lib/ui/icons';
import { RoomHead } from '../../components/RoomKit';
import { GROUP_AR, STATUS_AR, VERDICT_AR, MANUAL_KEYS } from '../../../lib/preflight/model';
import type { PfCheck, PfGroup, PfStatus } from '../../../lib/preflight/model';

const STAFF = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER'];
type Prog = { id: string; name_ar: string; start_date: string | null; end_date: string | null; status: string | null };
type Result = { program: Prog; lang: string; checks: PfCheck[]; score: number; fails: number; warns: number; manual: number; verdict: 'go' | 'hold' | 'stop'; daysToStart: number | null; counts: { approved: number; recipients: number } };
const ORDER: PfGroup[] = ['people', 'miaar', 'clock', 'evaluate', 'attendance', 'mail', 'auth'];
const fmt = (d?: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

function Page() {
  const db = useMemo(() => supabase(), []); const router = useRouter(); const sp = useSearchParams();
  const [ready, setReady] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [programs, setPrograms] = useState<Prog[]>([]); const [pid, setPid] = useState(sp.get('program') || ''); const [res, setRes] = useState<Result | null>(null); const [busy, setBusy] = useState('');
  const say = (m: string) => { setNotice(m); setTimeout(() => setNotice(''), 4000); };

  const api = async (method: 'GET' | 'POST', body?: any, q = '') => {
    const { data: s } = await db.auth.getSession();
    const r = await fetch(`/api/admin/preflight${q}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s?.session?.access_token || ''}` }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok || j.success === false) throw new Error(j.error || `HTTP ${r.status}`); return j;
  };
  const run = async (id = pid) => { if (!id) return; setBusy('run'); setError(''); try { setRes(await api('GET', undefined, `?program=${encodeURIComponent(id)}`)); } catch (e: any) { setError(e.message); } finally { setBusy(''); } };
  const mark = async (key: string, on: boolean) => { setBusy(key); try { await api('POST', { action: on ? 'mark' : 'unmark', program_id: pid, key }); say(on ? 'سُجِّل الإقرار' : 'أُلغي الإقرار'); await run(); } catch (e: any) { setError(e.message); } finally { setBusy(''); } };
  const testMail = async () => { if (!confirm('سيُرسَل رابط دخول حقيقيّ إلى عنوان الفحص عبر SMTP المضبوط في Supabase. متابعة؟')) return; setBusy('mail'); try { const j = await api('POST', { action: 'test_auth_mail', program_id: pid }); say(j.test?.ok ? 'قَبِل Supabase الإرسال' : 'فشل الإرسال — انظر التفاصيل'); await run(); } catch (e: any) { setError(e.message); } finally { setBusy(''); } };

  useEffect(() => { (async () => {
    const { data: { user } } = await db.auth.getUser(); if (!user) { router.replace('/login?next=/admin/preflight'); return; }
    const { data: p } = await db.from('profiles').select('role').eq('id', user.id).single(); if (!STAFF.includes(String((p as any)?.role || '').toUpperCase())) { router.replace('/dashboard'); return; }
    const today = new Date().toISOString().slice(0, 10);
    const { data: ps } = await db.from('programs').select('id,name_ar,start_date,end_date,status').is('archived_at', null).order('start_date', { ascending: false }).limit(200);
    const list = ((ps || []) as Prog[]).sort((a, b) => { const ua = a.start_date && a.start_date >= today ? 0 : 1, ub = b.start_date && b.start_date >= today ? 0 : 1; return ua - ub || String(a.start_date).localeCompare(String(b.start_date)); });
    setPrograms(list); setReady(true);
    const first = sp.get('program') || list.find((x) => x.start_date && x.start_date >= today)?.id || ''; if (first) { setPid(first); run(first); }
  })(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groups = useMemo(() => { const m = new Map<PfGroup, PfCheck[]>(); for (const c of res?.checks || []) { const l = m.get(c.group) || []; l.push(c); m.set(c.group, l); } return ORDER.filter((g) => m.has(g)).map((g) => ({ g, items: m.get(g)! })); }, [res]);
  const worst = (items: PfCheck[]): PfStatus => items.some((c) => c.status === 'fail') ? 'fail' : items.some((c) => c.status === 'manual') ? 'manual' : items.some((c) => c.status === 'warn') ? 'warn' : 'ok';

  if (!ready) return <div className="pf rm-page"><style>{CSS}</style><div className="rm-card">{error || 'جارٍ التحميل…'}</div></div>;
  return (
    <div className="pf rm-page" dir="rtl"><style>{CSS}</style>
      <RoomHead title={<>فحص الإقلاع</>} desc={<><p>قبل اليوم الأوّل لأيّ برنامج: هل يصل البريد؟ هل تدخل الطالبة؟ هل الدعوة بلغتها؟ هل الساعة والروابط والحضور في مواعيدها؟ الأخضر يطمئن، الأحمر يمنع، والأصفر يحتاج عينك.</p></>}
        actions={<>
          <select className="rm-btn pf-sel" value={pid} onChange={(e) => { setPid(e.target.value); setRes(null); router.replace(`/admin/preflight?program=${e.target.value}`); run(e.target.value); }} aria-label="البرنامج">
            <option value="">— اختر برنامجًا —</option>
            {programs.map((p) => <option key={p.id} value={p.id}>{p.name_ar} · {fmt(p.start_date)}</option>)}
          </select>
          <button className="rm-btn" onClick={() => run()} disabled={!pid || busy === 'run'}><Icon name="refresh" size={16} /> {busy === 'run' ? 'يفحص…' : 'أعد الفحص'}</button>
          <Link href="/admin/readiness" className="rm-btn"><Icon name="compass" size={16} /> جاهزية البرنامج</Link>
        </>} />
      {error && <div className="rm-alert" onClick={() => setError('')}>{error}</div>}{notice && <div className="pf-ok">{notice}</div>}

      {res && <>
        <section className={`rm-card pf-verdict v-${res.verdict}`} data-testid="pf-verdict">
          <div className="pf-vhead"><b>{VERDICT_AR[res.verdict].label}</b><span>{VERDICT_AR[res.verdict].hint}</span></div>
          <div className="pf-meta"><bdi>{res.program.name_ar}</bdi> · {fmt(res.program.start_date)} → {fmt(res.program.end_date)} · لغة المجموعة <b>{res.lang}</b>{res.daysToStart !== null && <> · {res.daysToStart > 0 ? `بعد ${res.daysToStart} يومًا` : res.daysToStart === 0 ? 'اليوم' : `بدأ قبل ${-res.daysToStart} يومًا`}</>}</div>
          <div className="rm-kpis pf-kpis"><div><small>النتيجة</small><b>{res.score}%</b></div><div className={res.fails ? 'hot' : ''}><small>يمنع</small><b>{res.fails}</b></div><div><small>تنبيه</small><b>{res.warns}</b></div><div><small>إقرار</small><b>{res.manual}</b></div><div><small>معتمدون</small><b>{res.counts.approved}</b></div><div><small>مستلمو مِعيار</small><b>{res.counts.recipients}</b></div></div>
        </section>

        {groups.map(({ g, items }) => (
          <section key={g} className={`rm-card pf-group st-${worst(items)}`} data-testid={`pf-group-${g}`}>
            <header><b>{GROUP_AR[g]}</b><span className={`pf-chip ${worst(items)}`}>{STATUS_AR[worst(items)]}</span>
              {g === 'auth' && <button className="rm-btn pf-mini" onClick={testMail} disabled={!!busy}><Icon name="mail" size={14} /> {busy === 'mail' ? '…' : 'اختبر بريد الدخول'}</button>}
            </header>
            <ul>
              {items.map((c) => { const mk = c.id.startsWith('manual-') ? c.id.slice(7) : ''; return (
                <li key={c.id} className={`pf-row ${c.status}`} data-testid={`pf-${c.id}`}>
                  <span className={`pf-dot ${c.status}`} aria-label={STATUS_AR[c.status]} />
                  <div className="pf-txt"><b>{c.label}</b><small>{c.detail}</small>{c.fix && c.status !== 'ok' && <code>{c.fix}</code>}</div>
                  <div className="pf-act">
                    {c.href && (c.href.startsWith('http') ? <a className="rm-btn pf-mini" href={c.href} target="_blank" rel="noreferrer">افتح ↗</a> : <Link className="rm-btn pf-mini" href={c.href}>افتح</Link>)}
                    {mk && (MANUAL_KEYS as readonly string[]).includes(mk) && (c.status === 'ok'
                      ? <button className="rm-btn pf-mini" disabled={!!busy} onClick={() => mark(mk, false)}>ألغِ الإقرار</button>
                      : <button className="rm-btn pf-mini pf-primary" disabled={!!busy} onClick={() => mark(mk, true)}>تحقّقتُ ✓</button>)}
                  </div>
                </li>); })}
            </ul>
          </section>
        ))}
        <p className="pf-foot">الإقرارات اليدويّة تُحفظ باسمك وتاريخك وتُعتبر قديمة بعد 60 يومًا. اختبار بريد الدخول يرسل رسالة حقيقيّة واحدة إلى preflight@نطاق الموقع.</p>
      </>}
      {!res && pid && !error && <div className="rm-card rm-empty"><Icon name="spinner" size={28} /><b>يفحص…</b></div>}
      {!pid && <div className="rm-card rm-empty"><Icon name="shield" size={34} /><b>اختر برنامجًا</b><span>الأقرب انطلاقًا يظهر أوّلًا.</span></div>}
    </div>
  );
}

export default function PreflightPage() { return <Suspense fallback={<div className="rm-page"><div className="rm-card">جارٍ التحميل…</div></div>}><Page /></Suspense>; }

const CSS = `
.pf .pf-sel{max-width:min(60vw,420px);text-overflow:ellipsis}
.pf .pf-ok{background:#E8F3EF;color:#1F4F4A;border:1px solid #BFE0D6;border-radius:12px;padding:8px 12px;margin:8px 0}
.pf .pf-verdict{border-inline-start:6px solid #D9A866}
.pf .pf-verdict.v-go{border-inline-start-color:#2F6B66}.pf .pf-verdict.v-hold{border-inline-start-color:#D9A866}.pf .pf-verdict.v-stop{border-inline-start-color:#B3261E}
.pf .pf-vhead{display:flex;gap:12px;align-items:baseline;flex-wrap:wrap}.pf .pf-vhead b{font-size:1.35rem;color:#3A1F36}.pf .pf-vhead span{color:#8E7F8A}
.pf .pf-meta{color:#5d4c58;margin:6px 0 10px;font-size:.95rem}
.pf .pf-kpis{margin:0}
.pf .pf-group header{display:flex;align-items:center;gap:10px;margin-bottom:6px}.pf .pf-group header b{font-size:1.05rem;color:#3A1F36}
.pf .pf-group ul{list-style:none;margin:0;padding:0}
.pf .pf-row{display:grid;grid-template-columns:14px 1fr auto;gap:10px;align-items:start;padding:9px 4px;border-top:1px solid #F1E9E2}
.pf .pf-row:first-child{border-top:0}
.pf .pf-dot{width:12px;height:12px;border-radius:50%;margin-top:6px;background:#CFC6C9}
.pf .pf-dot.ok{background:#2F6B66}.pf .pf-dot.warn{background:#D9A866}.pf .pf-dot.fail{background:#B3261E}.pf .pf-dot.manual{background:#7A5C8E}.pf .pf-dot.na{background:#CFC6C9}
.pf .pf-txt b{display:block}.pf .pf-txt small{display:block;color:#5d4c58;line-height:1.6}.pf .pf-txt code{display:inline-block;margin-top:4px;font-size:.8rem;background:#FBF4EE;border:1px solid #F1D9A8;border-radius:8px;padding:2px 8px;direction:ltr}
.pf .pf-act{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.pf .pf-mini{padding:4px 10px;font-size:.85rem}.pf .pf-primary{background:#3A1F36;color:#fff;border-color:#3A1F36}
.pf .pf-chip{font-size:.78rem;border-radius:999px;padding:2px 10px;background:#EEE}
.pf .pf-chip.ok{background:#E8F3EF;color:#1F4F4A}.pf .pf-chip.warn{background:#FBF4EE;color:#8a5a12}.pf .pf-chip.fail{background:#FBE9E7;color:#B3261E}.pf .pf-chip.manual{background:#F1EAF6;color:#5b3f70}
.pf .pf-foot{color:#8E7F8A;font-size:.85rem;margin:8px 4px}
@media (max-width:640px){.pf .pf-row{grid-template-columns:14px 1fr}.pf .pf-act{grid-column:2;justify-content:flex-start}}
`;
