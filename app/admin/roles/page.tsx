'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * /admin/roles — الأدوار والدعوات (P42-أ) — مصطلحات معتمدة (2026-11-15): دور · صلاحية · إسناد · الصفحة الرئيسة للدور
 *  دعوة: بريد + أدوار (حتى 5) + جهة اختيارية + رسالة → رابط لمرة واحدة يُنسخ ويُرسل (واتساب/بريد) — لا إرسال آلي
 *  الصلاحيات: جدول حيّ مع إلغاء فوري · الدعوات: الحالة والنسخ والإلغاء · قائمة الأدوار: 16 دورًا نظاميًا + أدوار مخصّصة
 *  الطاقم يرى؛ مدير النظام وحده يكتب. كل كتابة تُسجَّل في درع أَثَر.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabase/client';
import { Icon } from '../../../lib/ui/icons';
import PortalAdminTabs from '../../components/PortalAdminTabs';
import { qrSvg } from '../../../lib/certificates/qr';

import { RoomHead } from '../../components/RoomKit'; /* هـ-3 ح «عدّة الغرفة» */
type InviteState = 'pending' | 'accepted' | 'expired' | 'revoked';
const INVITE_STATE_AR: Record<InviteState, string> = { pending: 'بانتظار القبول', accepted: 'مقبولة', expired: 'منتهية', revoked: 'ملغاة' }; // نسخة عميل (lib/portal/roles يستورد crypto)

type Role = { code: string; name_ar: string; name_en: string; scope: string; landing: string; permissions: string[]; is_staff: boolean; legacy_role: string | null; is_system: boolean; active: boolean; sort: number; cancelled_at?: string | null; cancel_reason?: string | null };
type Grant = { id: string; user_id: string | null; email: string; role_code: string; org_id: string | null; source: string; created_at: string; note: string | null; expires_at?: string | null };
type Inv = { id: string; email: string | null; full_name: string | null; role_codes: string[]; org_id: string | null; message: string | null; expires_at: string; created_at: string; state: InviteState; kind?: 'personal' | 'group'; max_uses?: number; uses?: number; label?: string | null };
const GROUP_STATE_AR: Record<InviteState, string> = { pending: 'مفتوحة', accepted: 'اكتملت المقاعد', expired: 'منتهية', revoked: 'ملغاة' };
type Org = { id: string; name_ar: string; name_en: string | null };
type Data = { roles: Role[]; grants: Grant[]; invites: Inv[]; orgs: Org[]; me: { roles: string[]; admin: boolean }; invite_days: number; separation?: { pairs: Array<[string, string]>; violations: Array<{ email: string; roles: [string, string] }>; task_owners: Array<{ task: string; role: string; owner: string; reverted: boolean }>; without_tasks: string[] } };
const fmt = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString('ar-SA-u-nu-latn', { dateStyle: 'medium' }) : '—';
const SCOPE_AR: Record<string, string> = { platform: 'البوّابة', org: 'الجهة', personal: 'شخصي' };

export default function AdminRolesPage() {
  const db = supabase(); const router = useRouter();
  const [ready, setReady] = useState(false); const [error, setError] = useState(''); const [ok, setOk] = useState(''); const [tok, setTok] = useState(''); const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<'invite' | 'grants' | 'invites' | 'catalog'>('invite'); const [busy, setBusy] = useState('');
  const [email, setEmail] = useState(''); const [fullName, setFullName] = useState(''); const [picked, setPicked] = useState<string[]>([]); const [orgId, setOrgId] = useState(''); const [message, setMessage] = useState(''); const [direct, setDirect] = useState(false);
  const [group, setGroup] = useState(false); const [seats, setSeats] = useState(20); const [label, setLabel] = useState(''); const [exp, setExp] = useState(''); /* P87: تاريخ انتهاء الدور (فارغ = المدة الافتراضية) */
  const [made, setMade] = useState<{ url: string; text: string; expires_at: string; kind?: string; max_uses?: number; label?: string | null } | null>(null); const [q, setQ] = useState('');
  const [nr, setNr] = useState({ code: '', name_ar: '', name_en: '', scope: 'platform', landing: '/hub', is_staff: true, legacy_role: 'QUALITY_ANALYST', permissions: '' });
  const fresh = useCallback(async () => { const { data: s } = await db.auth.getSession(); const tk = s.session?.access_token || tok; if (tk !== tok) setTok(tk); return tk; }, [db, tok]);
  async function load(tk: string) { const j = await fetch('/api/admin/roles', { headers: { Authorization: `Bearer ${tk}` }, cache: 'no-store' }).then(r => r.json()).catch(() => null); if (!j?.success) { setError(j?.error || 'تعذّر التحميل'); return false; } setData(j); return true; }
  useEffect(() => {
    (async () => {
      const { data: { user } } = await db.auth.getUser(); if (!user) { router.replace('/login?next=/admin/roles'); return; }
      const { data: s } = await db.auth.getSession(); const tk = s.session?.access_token || ''; setTok(tk); const okk = await load(tk); if (!okk) { setTimeout(() => router.replace('/hub'), 1200); } setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function post(body: any) { return fetch('/api/admin/roles', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await fresh()}` }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => null); }
  const roles = data?.roles || []; const active = roles.filter(r => r.active); const admin = !!data?.me.admin;
  /* P88: دور يتعارض مع ما اخترته في هذه الدعوة يُعطَّل ولا يُختار (فصل المهام) */
  const sepPairs = data?.separation?.pairs || [];
  const clashWith = (c: string) => sepPairs.some(([a, b]) => (a === c && picked.includes(b)) || (b === c && picked.includes(a)));
  const orgName = (id: string | null) => id ? (data?.orgs.find(o => o.id === id)?.name_ar || id.slice(0, 8)) : '—';
  const roleName = (c: string) => roles.find(r => r.code === c)?.name_ar || c;
  const toggle = (c: string) => setPicked(p => p.includes(c) ? p.filter(x => x !== c) : p.length >= 5 ? p : [...p, c]);
  const needOrg = picked.some(c => roles.find(r => r.code === c)?.scope === 'org');

  async function submitInvite(e: React.FormEvent) {
    e.preventDefault(); setError(''); setOk(''); setMade(null); setBusy('invite');
    const j = await post(group && !direct ? { action: 'invite', kind: 'group', label, max_uses: seats, roles: picked, org_id: orgId || null, message, expires_at: exp || null } : { action: direct ? 'grant' : 'invite', email, full_name: fullName, roles: picked, org_id: orgId || null, message, expires_at: exp || null });
    setBusy(''); if (!j?.success) { setError(j?.error || 'تعذّر'); return; }
    if (direct) { setOk(`مُنحت مباشرة: ${(j.granted || []).map(roleName).join(' · ') || 'لا جديد'}${j.already?.length ? ` (كانت لديه: ${j.already.map(roleName).join(' · ')})` : ''}`); }
    else setMade({ url: j.url, text: j.text, expires_at: j.expires_at, kind: j.kind, max_uses: j.max_uses, label: j.label });
    setEmail(''); setFullName(''); setPicked([]); setMessage(''); setLabel(''); await load(await fresh());
  }
  /** ملصق QR للطباعة (P42-ب): نافذة طباعة بسيطة بهوية أَثَر — بلا تخزين للرابط */
  function printPoster() {
    if (!made) return; const names = picked.length ? picked.map(roleName).join(' · ') : '';
    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>دعوة أَثَر — ${made.label || ''}</title><style>body{font-family:var(--font-ar),"IBM Plex Sans Arabic",system-ui,sans-serif;margin:0;padding:40px;color:#3A1F36;text-align:center}h1{font-size:34px;margin:0 0 6px}h2{font-size:22px;color:#D4614A;margin:0 0 18px;font-weight:700}.qr{display:inline-block;padding:18px;border:6px solid #D9A866;border-radius:24px;background:#fff}.qr svg{width:360px;height:360px}p{font-size:16px;line-height:1.9;color:#4A3645}code{direction:ltr;display:block;font-size:13px;color:#8E7F8A;word-break:break-all;margin-top:10px}.foot{margin-top:28px;font-size:13px;color:#8E7F8A}@media print{body{padding:20px}}</style></head><body><h1>أَثَر — ${made.label || 'دعوة جماعية'}</h1><h2>${names}</h2><div class="qr">${qrSvg(made.url, 360)}</div><p>امسح الرمز بكاميرا جوالك، ثم ادخل ببريدك — يُفعَّل حسابك فورًا.<br>${made.max_uses || ''} مقعدًا · صالحة حتى ${fmt(made.expires_at)}</p><code>${made.url}</code><div class="foot">بوّابة أَثَر — التدريب ما بعد الذكاء الاصطناعي · نبني القدرة ونُثبت الأثر</div><script>window.onload=function(){window.print()}</script></body></html>`;
    const w = window.open('', '_blank', 'noopener,width=720,height=900'); if (!w) { setError('السماح بالنوافذ المنبثقة مطلوب للطباعة'); return; } w.document.write(html); w.document.close();
  }
  async function copy(t: string) { try { await navigator.clipboard.writeText(t); setOk('نُسخ'); setTimeout(() => setOk(''), 1500); } catch { setError('تعذّر النسخ — حدّد النص وانسخه يدويًا'); } }
  async function revoke(g: Grant) { if (!confirm(`إلغاء دور «${roleName(g.role_code)}» عن ${g.email}؟ يسري فورًا.`)) return; setBusy(g.id); const j = await post({ action: 'revoke', grant_id: g.id }); if (!j?.success) setError(j?.error || 'تعذّر الإلغاء'); await load(await fresh()); setBusy(''); }
  async function revokeInvite(i: Inv) { if (!confirm(`إلغاء دعوة ${i.kind === 'group' ? `«${i.label}»` : i.email}؟`)) return; setBusy(i.id); const j = await post({ action: 'revoke_invite', invite_id: i.id }); if (!j?.success) setError(j?.error || 'تعذّر'); await load(await fresh()); setBusy(''); }
  async function createRole(e: React.FormEvent) { e.preventDefault(); setError(''); setBusy('role'); const j = await post({ action: 'role_create', ...nr, code: nr.code.toUpperCase(), permissions: nr.permissions.split(/[,\s،]+/).filter(Boolean), legacy_role: nr.is_staff ? nr.legacy_role : null }); setBusy(''); if (!j?.success) { setError(j?.error || 'تعذّر'); return; } setOk(`أُنشئ الدور ${j.code}`); setNr({ code: '', name_ar: '', name_en: '', scope: 'platform', landing: '/hub', is_staff: true, legacy_role: 'QUALITY_ANALYST', permissions: '' }); await load(await fresh()); }
  async function toggleRole(r: Role) { setBusy(r.code); const j = await post({ action: 'role_toggle', code: r.code, active: !r.active }); if (!j?.success) setError(j?.error || 'تعذّر'); await load(await fresh()); setBusy(''); }

  const grants = useMemo(() => (data?.grants || []).filter(g => !q || g.email.includes(q.toLowerCase()) || roleName(g.role_code).includes(q) || g.role_code.includes(q.toUpperCase())), [data, q, roles]); // eslint-disable-line react-hooks/exhaustive-deps
  const pendingInv = (data?.invites || []).filter(i => i.state === 'pending').length;
  const byEmail = useMemo(() => { const m = new Map<string, Grant[]>(); for (const g of data?.grants || []) m.set(g.email, [...(m.get(g.email) || []), g]); return m; }, [data]);

  if (!ready) return <div className="rl rm-page"><style dangerouslySetInnerHTML={{ __html: CSS }} /><div className="rl-wrap"><div className="rm-card">{error ? <span className="rl-err">{error}</span> : 'جارٍ فتح الأدوار…'}</div></div></div>;
  return (
    <div className="rl rm-page"><style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="rl-wrap">
        <RoomHead
        title={<>الأدوار والدعوات</>}
        desc={<><p>دعوة واحدة لكل مستخدم: تدعو الشخص برابط واحد، يدخل ببريده، فتُفتح له صفحات دوره فقط. {admin ? '' : '(أنت تقرأ فقط — الكتابة لمدير النظام)'}</p></>}
      />
        <PortalAdminTabs counts={{ '/admin/roles': pendingInv }} />
        {error && <div className="rl-err" role="alert">{error}</div>}{ok && <div className="rl-ok" role="status">{ok}</div>}
        <div className="rm-kpis" data-testid="roles-kpis">
          <span><b>{byEmail.size}</b> مستخدمًا لهم أدوار</span><span><b>{data?.grants.length || 0}</b> صلاحية فعّالة</span><span><b>{pendingInv}</b> دعوة بانتظار القبول</span><span><b>{active.length}</b> دورًا متاحًا ({roles.filter(r => !r.is_system).length} مخصّصة)</span>
        </div>
        <div className="rl-tabs" role="tablist">
          {(['invite', 'grants', 'invites', 'catalog'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)} data-testid={`roles-tab-${t}`}>{t === 'invite' ? 'دعوة جديدة' : t === 'grants' ? 'المستخدمون والأدوار' : t === 'invites' ? 'الدعوات' : 'قائمة الأدوار'}</button>)}
        </div>

        {tab === 'invite' && (
          <section className="rm-card">
            {made && (
              <div className="rl-made" data-testid="invite-made">
                <h3><Icon name="check" size={16} /> {made.kind === 'group' ? `الدعوة الجماعية «${made.label}» جاهزة — اعرض الرمز أو اطبع الملصق` : 'الدعوة جاهزة — انسخ الرابط وأرسله بالقناة التي تناسبك'}</h3>
                {made.kind === 'group' && <div className="rl-qrwrap"><div className="rl-qr" data-testid="invite-qr" dangerouslySetInnerHTML={{ __html: qrSvg(made.url, 200) }} /><div className="rl-qrside"><b>{made.max_uses} مقعدًا</b><span>كل من يمسح الرمز ويدخل ببريده يأخذ مقعدًا واحدًا ويُفعَّل حسابه فورًا.</span><button type="button" onClick={printPoster} data-testid="invite-print"><Icon name="print" size={14} /> اطبع الملصق</button></div></div>}
                <code dir="ltr" data-testid="invite-url">{made.url}</code>
                <div className="rl-row"><button type="button" onClick={() => copy(made.url)} data-testid="invite-copy"><Icon name="copy" size={14} /> نسخ الرابط</button><button type="button" onClick={() => copy(made.text)}><Icon name="copy" size={14} /> نسخ رسالة كاملة</button><a className="rm-btn" href={`https://wa.me/?text=${encodeURIComponent(made.text)}`} target="_blank" rel="noopener noreferrer"><Icon name="send" size={14} /> عبر واتساب</a><a className="rm-btn" href={`mailto:?subject=${encodeURIComponent('دعوة إلى بوّابة أَثَر')}&body=${encodeURIComponent(made.text)}`}><Icon name="mail" size={14} /> عبر البريد</a></div>
                <p className="rm-muted">الرابط يُعرض مرة واحدة ولا يُخزَّن — إن ضاع أنشئ دعوة جديدة. صالح حتى {fmt(made.expires_at)}.</p>
              </div>
            )}
            <form onSubmit={submitInvite} className="rl-form" data-testid="invite-form">
              <div className="rl-modes" role="tablist" aria-label="نوع الدعوة">
                <button type="button" role="tab" aria-selected={!group} className={!group ? 'on' : ''} onClick={() => setGroup(false)} data-testid="inv-kind-personal" disabled={!admin}><Icon name="mail" size={14} /> دعوة شخصية (بريد واحد)</button>
                <button type="button" role="tab" aria-selected={group} className={group ? 'on' : ''} onClick={() => { setGroup(true); setDirect(false); }} data-testid="inv-kind-group" disabled={!admin}><Icon name="qr" size={14} /> دعوة جماعية بـ QR (ورشة · دفعة)</button>
              </div>
              {!group ? <div className="rl-two">
                <label>البريد الإلكتروني<input type="email" required dir="ltr" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" data-testid="inv-email" disabled={!admin} /></label>
                <label>الاسم (اختياري)<input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="د. …" disabled={!admin} /></label>
              </div> : <div className="rl-two">
                <label>اسم الشعبة<input required value={label} onChange={e => setLabel(e.target.value)} maxLength={80} placeholder="ورشة مدرّبي الرياض — نوفمبر" data-testid="inv-label" disabled={!admin} /></label>
                <label>عدد المقاعد (2–500)<input type="number" min={2} max={500} required value={seats} onChange={e => setSeats(Number(e.target.value))} data-testid="inv-seats" disabled={!admin} /></label>
              </div>}
              <fieldset><legend>الأدوار (حتى 5) — اختر ما يخصّه فقط</legend>
                <div className="rl-roles" data-testid="inv-roles">
                  {active.map(r => <label key={r.code} className={picked.includes(r.code) ? 'on' : ''}><input type="checkbox" checked={picked.includes(r.code)} onChange={() => toggle(r.code)} disabled={!admin || (!picked.includes(r.code) && clashWith(r.code))} data-testid={`inv-role-${r.code}`} title={clashWith(r.code) ? 'يتعارض مع دور اخترته (فصل المهام)' : undefined} /><b>{r.name_ar}</b><span>{r.name_en} · {SCOPE_AR[r.scope]}{r.is_staff ? ' · طاقم' : ''}</span></label>)}
                </div>
              </fieldset>
              <label>ينتهي الدور في (اتركه فارغًا لتطبيق مدة الدور الافتراضية)<input type="date" dir="ltr" value={exp} onChange={e => setExp(e.target.value)} disabled={!admin} data-testid="inv-expires" /></label>
              <div className="rl-two">
                <label>الجهة {needOrg ? <em>(مطلوبة لدور «مسؤول المؤسسة»)</em> : '(اختياري)'}<select value={orgId} onChange={e => setOrgId(e.target.value)} disabled={!admin} data-testid="inv-org"><option value="">— بلا جهة —</option>{data?.orgs.map(o => <option key={o.id} value={o.id}>{o.name_ar}</option>)}</select></label>
                <label>رسالة قصيرة تظهر في الدعوة (اختياري)<input value={message} onChange={e => setMessage(e.target.value)} maxLength={600} placeholder="مثال: نرحّب بك مديرًا لبرامج العربية ابتداءً من يناير" disabled={!admin} /></label>
              </div>
              {!group && <label className="rl-check"><input type="checkbox" checked={direct} onChange={e => setDirect(e.target.checked)} disabled={!admin} data-testid="inv-direct" /> إسناد مباشر بلا دعوة (لمستخدم مسجَّل أصلًا يحتاج دورًا إضافيًا الآن)</label>}
              <div className="rl-row"><button type="submit" disabled={!admin || busy === 'invite' || !picked.length} data-testid="inv-submit"><Icon name={direct ? 'check' : 'link'} size={16} /> {busy === 'invite' ? 'لحظة…' : direct ? 'أسنِد الدور الآن' : group ? 'أنشئ الدعوة الجماعية والرمز' : 'أنشئ رابط الدعوة'}</button><span className="rm-muted">{picked.length ? picked.map(roleName).join(' + ') : 'لم تختر دورًا بعد'}</span></div>
            </form>
          </section>
        )}

        {tab === 'grants' && (
          <section className="rm-card">
            <div className="rl-row"><input className="rl-search" value={q} onChange={e => setQ(e.target.value)} placeholder="ابحث بالبريد أو الدور…" aria-label="بحث" data-testid="grants-q" /><span className="rm-muted">{grants.length} صلاحية</span></div>
            <div className="rl-tablewrap"><table className="rm-table" data-testid="grants-table"><thead><tr><th>البريد</th><th>الدور</th><th>الجهة</th><th>المصدر</th><th>منذ</th><th>الحالة</th><th></th></tr></thead><tbody>
              {grants.map(g => <tr key={g.id} data-testid="grant-row"><td dir="ltr">{g.email}</td><td><b>{roleName(g.role_code)}</b> <small>{g.role_code}</small></td><td>{orgName(g.org_id)}</td><td>{g.source === 'invite' ? 'دعوة' : g.source === 'manual' ? 'إسناد مباشر' : g.source}</td><td>{fmt(g.created_at)}</td><td>{g.user_id ? <span className="rl-tag ok">مرتبط بحساب</span> : <span className="rl-tag">بانتظار أول دخول</span>}{g.expires_at && <small className="rm-muted" data-testid="grant-expires"> · {new Date(g.expires_at).getTime() <= Date.now() ? 'انتهى' : 'ينتهي'} {fmt(g.expires_at)}</small>}</td><td>{admin && <button type="button" className="rl-x" onClick={() => revoke(g)} disabled={busy === g.id} data-testid="grant-revoke">إلغاء</button>}</td></tr>)}
              {!grants.length && <tr><td colSpan={7} className="rm-muted">لا صلاحيات بعد — ابدأ بدعوة.</td></tr>}
            </tbody></table></div>
          </section>
        )}

        {tab === 'invites' && (
          <section className="rm-card">
            <div className="rl-tablewrap"><table className="rm-table" data-testid="invites-table"><thead><tr><th>البريد</th><th>الاسم</th><th>الأدوار</th><th>الجهة</th><th>الحالة</th><th>تنتهي</th><th></th></tr></thead><tbody>
              {(data?.invites || []).map(i => <tr key={i.id} data-testid="invite-row" data-state={i.state} data-kind={i.kind || 'personal'}><td dir={i.kind === 'group' ? 'rtl' : 'ltr'}>{i.kind === 'group' ? <><Icon name="qr" size={13} /> {i.label} <small className="rm-muted">({i.uses || 0}/{i.max_uses})</small></> : i.email}</td><td>{i.full_name || '—'}</td><td>{i.role_codes.map(roleName).join(' · ')}</td><td>{orgName(i.org_id)}</td><td><span className={`rl-tag ${i.state === 'accepted' ? 'ok' : i.state === 'pending' ? 'warn' : ''}`}>{i.kind === 'group' ? GROUP_STATE_AR[i.state] : INVITE_STATE_AR[i.state]}</span></td><td>{fmt(i.expires_at)}</td><td>{admin && i.state === 'pending' && <button type="button" className="rl-x" onClick={() => revokeInvite(i)} disabled={busy === i.id} data-testid="invite-revoke">إلغاء</button>}</td></tr>)}
              {!data?.invites.length && <tr><td colSpan={7} className="rm-muted">لا دعوات بعد.</td></tr>}
            </tbody></table></div>
            <p className="rm-muted">الرابط نفسه لا يُعرض هنا (لا نخزّنه) — إن احتاج الشخص رابطًا جديدًا ألغِ الدعوة وأنشئ أخرى.</p>
          </section>
        )}

        {tab === 'catalog' && (
          <section className="rm-card">
            <div className="rl-tablewrap"><table className="rm-table" data-testid="catalog-table"><thead><tr><th>الدور</th><th>الرمز</th><th>النطاق</th><th>الصفحة الرئيسة</th><th>إداري؟</th><th>جسر قديم</th><th>الحالة</th><th></th></tr></thead><tbody>
              {roles.map(r => <tr key={r.code} data-testid="catalog-row"><td><b>{r.name_ar}</b><br /><small dir="ltr">{r.name_en}</small>{!r.is_system && <><br /><small className="rm-muted" dir="ltr" data-testid="role-tasks">{(r.permissions || []).join(' · ') || 'بلا مهام'}</small></>}</td><td dir="ltr"><code>{r.code}</code></td><td>{SCOPE_AR[r.scope]}</td><td dir="ltr">{r.landing}</td><td>{r.is_staff ? 'نعم' : '—'}</td><td dir="ltr">{r.legacy_role || '—'}</td><td>{r.cancelled_at ? <span className="rl-tag" data-testid="role-cancelled">ملغى — مهامه لمدير النظام</span> : r.active ? <span className="rl-tag ok">فعّالة</span> : <span className="rl-tag">معطَّلة</span>}{r.is_system ? '' : <span className="rl-tag">مخصّصة</span>}</td><td>{admin && !r.is_system && <button type="button" className="rl-x" onClick={() => toggleRole(r)} disabled={busy === r.code}>{r.active ? 'تعطيل' : 'تفعيل'}</button>}</td></tr>)}
            </tbody></table></div>
            {admin && (
              <form onSubmit={createRole} className="rl-form rl-newrole" data-testid="role-form">
                <h3>دور مخصّص «حسب الاحتياج»</h3>
                <div className="rl-two"><label>الرمز (لاتيني كبير)<input dir="ltr" required value={nr.code} onChange={e => setNr({ ...nr, code: e.target.value.toUpperCase() })} placeholder="PARTNER_LIAISON" pattern="[A-Za-z][A-Za-z0-9_]{1,39}" data-testid="nr-code" /></label><label>الاسم العربي<input required value={nr.name_ar} onChange={e => setNr({ ...nr, name_ar: e.target.value })} placeholder="منسّق الشراكات" data-testid="nr-name" /></label></div>
                <div className="rl-two"><label>الاسم الإنجليزي<input dir="ltr" required value={nr.name_en} onChange={e => setNr({ ...nr, name_en: e.target.value })} placeholder="Partnerships liaison" /></label><label>الصفحة الرئيسة للدور (مسار داخلي)<input dir="ltr" value={nr.landing} onChange={e => setNr({ ...nr, landing: e.target.value })} /></label></div>
                <div className="rl-two"><label>النطاق<select value={nr.scope} onChange={e => setNr({ ...nr, scope: e.target.value })}><option value="platform">المنصة</option><option value="org">الجهة</option><option value="personal">شخصي</option></select></label><label>الصلاحيات (مفصولة بفواصل)<input dir="ltr" value={nr.permissions} onChange={e => setNr({ ...nr, permissions: e.target.value })} placeholder="programs.read, contracts.read" /></label></div>
                <label className="rl-check"><input type="checkbox" checked={nr.is_staff} onChange={e => setNr({ ...nr, is_staff: e.target.checked })} /> دور إداري (يرى صفحات الإدارة التي تخصّه)</label>
                {nr.is_staff && <label>مستوى الجسر القديم (ما تراه الصفحات القديمة)<select value={nr.legacy_role} onChange={e => setNr({ ...nr, legacy_role: e.target.value })}><option value="QUALITY_ANALYST">QUALITY_ANALYST — قراءة ومتابعة</option><option value="PROGRAM_MANAGER">PROGRAM_MANAGER — تشغيل البرامج</option><option value="TRAINER">TRAINER — مدرّب</option></select></label>}
                <div className="rl-row"><button type="submit" disabled={busy === 'role'} data-testid="nr-submit"><Icon name="star" size={16} /> إنشاء الدور</button></div>
              </form>
            )}
          </section>
        )}
        <p className="rl-foot">المصطلحات: «الدور» ما يُسنَد للمستخدم، و«الصلاحية» أثره الفعلي في النظام، ولكل دور صفحة رئيسة تُفتح بعد الدخول. في العقود والشهادات نستخدم الاسم الرسمي للدور.</p>
      </div>
    </div>
  );
}

const CSS = `
.rl{}.rl-wrap{max-width:1180px;margin:0 auto}
.rl-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 14px}.rl-tabs button{border:1px solid #EADFD6;background:#fff;border-radius:999px;padding:8px 14px;font-weight:800;color:#4A3645;cursor:pointer;font-family:inherit;min-height:40px}.rl-tabs button.on{background:#3A1F36;color:#fff;border-color:#3A1F36}
.rl-form{display:grid;gap:14px}.rl-form label{display:grid;gap:6px;font-weight:700;color:#3A1F36;font-size:14px}.rl-form label em{font-style:normal;color:#8A5A1E;font-weight:600}.rl-form input,.rl-form select{border:1.5px solid #D9CBC2;border-radius:12px;padding:10px 12px;font-size:15px;font-family:inherit;font-weight:500;width:100%;box-sizing:border-box;min-height:44px}.rl-form input:focus-visible,.rl-form select:focus-visible{outline:3px solid #D4614A;outline-offset:1px}
.rl-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:720px){.rl-two{grid-template-columns:1fr}}
.rl-form fieldset{border:1px dashed #D9CBC2;border-radius:14px;padding:12px}.rl-form legend{font-weight:800;color:#3A1F36;padding:0 6px}
.rl-roles{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}.rl-roles label{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;column-gap:8px;align-items:center;border:1px solid #EADFD6;border-radius:12px;padding:8px 10px;cursor:pointer;font-weight:600}.rl-roles label.on{border-color:#D4614A;background:#FBEDE7}.rl-roles input{grid-row:1/3;width:18px;height:18px;min-height:0}.rl-roles b{color:#3A1F36}.rl-roles span{color:#8E7F8A;font-size:11px;grid-column:2}
.rl-modes{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.rl-modes button{display:inline-flex;gap:6px;align-items:center;min-height:44px;padding:8px 14px;border-radius:10px;border:1px solid #EADFD6;background:#fff;color:#4A3645;font:inherit;font-weight:800;cursor:pointer}.rl-modes button.on{background:#3A1F36;color:#fff;border-color:#3A1F36}.rl-modes button:focus-visible{outline:3px solid #D4614A;outline-offset:2px}
.rl-qrwrap{display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin:10px 0}.rl-qr{background:#fff;border:4px solid #D9A866;border-radius:16px;padding:10px;line-height:0}.rl-qr svg{width:200px;height:200px}.rl-qrside{display:grid;gap:6px;max-width:320px}.rl-qrside b{font-size:18px;color:#3A1F36}.rl-qrside span{color:#5C4858;font-size:13px;line-height:1.7}.rl-qrside button{justify-self:start}
.rl-check{display:flex!important;gap:8px;align-items:center;font-weight:600!important}.rl-check input{width:18px;height:18px;min-height:0!important}
.rl-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.rl-form button,.rl-made button,.rm-btn{display:inline-flex;gap:6px;align-items:center;border:0;border-radius:12px;padding:10px 16px;background:#3A1F36;color:#fff;font-weight:800;cursor:pointer;font-family:inherit;font-size:14px;min-height:44px;text-decoration:none}.rl-form button:disabled{opacity:.5;cursor:not-allowed}.rl-made button,.rm-btn{background:#D4614A}
.rl-made{border:1px solid #BFE1DC;background:#E6F3F1;border-radius:14px;padding:14px;margin-bottom:16px;display:grid;gap:10px}.rl-made h3{margin:0;color:#1F4F4A;display:flex;gap:6px;align-items:center;font-size:16px}.rl-made code{display:block;background:#fff;border:1px solid #BFE1DC;border-radius:10px;padding:10px;word-break:break-all;font-size:13px;color:#3A1F36}
.rl-search{border:1.5px solid #D9CBC2;border-radius:12px;padding:9px 12px;font-family:inherit;font-size:15px;min-width:260px;min-height:44px}
.rl-tablewrap{overflow:auto;margin-top:10px}.rm-table code{background:#F6EBE0;padding:1px 6px;border-radius:6px;font-size:12px}
.rl-tag{display:inline-block;border-radius:999px;padding:2px 9px;font-size:12px;background:#F6EBE0;color:#5C4858;margin-inline-end:4px}.rl-tag.ok{background:#E6F3F1;color:#1F4F4A}.rl-tag.warn{background:#FBF4EE;color:#8A5A1E}
.rl-x{border:1px solid #F3C4B6;background:#fff;color:#9A3A2A;border-radius:10px;padding:6px 10px;font-weight:800;cursor:pointer;font-family:inherit;min-height:36px}.rl-x:disabled{opacity:.5}
.rl-newrole{margin-top:18px;padding-top:16px;border-top:1px dashed #EADFD6}.rl-newrole h3{margin:0;color:#3A1F36}
.rl-err{color:#9A3A2A;background:#FBEDE7;border-radius:10px;padding:10px 12px;margin:8px 0}.rl-ok{color:#1F4F4A;background:#E6F3F1;border-radius:10px;padding:10px 12px;margin:8px 0}
.rl-foot{margin-top:20px;color:#B3A5AE;font-size:12px;line-height:1.8}
`;
