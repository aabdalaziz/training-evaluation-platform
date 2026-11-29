'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * «سجلّ مِعيار» (م5-أ) — لسان 07 في /admin/miaar/ledger
 *  جدول النتائج بمرشّحاته (مدّة · دعوة · وسم · مستوى · حالة · قرار · بريد) · تحديد متعدّد وشريط إجراءات جماعية
 *  أمام كل متقدّم «سُلَّم المستوى» (Pre-A1…C2؛ الحلقة الذهبية = توصية مِعيار) + برنامج → [اعتمد]، وشريط أدوات صغير (البطاقة · أرشفة · إعادة · حذف)؛ و«لوحة التسكين»: مسارات بالمستوى تُسحب إليها البطاقات ويُعتمد المسار كلّه ببرنامجه
 *  (النسخة الأولى كانت: قائمة مستوى التسكين (Pre-A1…C2) مملوءة بتوصية مِعيار + برنامج (بمقاعده المتبقية) → [اعتمد] · [البطاقة] · [أرشفة] · [السماح بالإعادة] · [حذف]
 *  «المنطقة الرمادية» ذهبية: قرار يحتاج إنسانًا — لا يُسكَّن تلقائيًّا أبدًا. الحذف فوري بلا سلّة: «صدّر CSV أولًا» ظاهر دائمًا، والجماعي يحتاج كتابة العدد.
 *  «توزيع الشُّعب»: لوحة السعة الحيّة. «سجلّ المتقدّم»: كل محاولاته وأذونه وتسجيلاته في نافذة واحدة.
 *  P53-ب «أرسل من بريدك»: لكل متقدّم زرّ يفتح رسالة جاهزة في بريد الموظّف (mailto: الموضوع + النصّ + رابط بطاقته) قبل تفعيل البريد الآلي؛
 *    «نسخ الرسائل الجاهزة» للمحدّدين/المطابقين — رسالة لكل طالب وحده (لا BCC)؛ علامة «أُرسلت ✓» محلية في متصفّح الموظّف فقط (localStorage، لا خادم).
 */
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../../lib/ui/icons';
import { resultMailDraft, bulkMailText, readMailed, markMailed } from '../../../lib/miaar/mail-draft'; /* P53-ب */

type Decision = { level: string | null; status: string; source: string; program_id: string | null; program_name: string | null; classroom: string | null; decided_at: string | null; gray_reason: string | null; note: string | null };
type Row = { id: string; email: string; name: string; taken_at: string; code: string | null; demonstrated: string; entry: string; percent: number | null; confidence: string; form_code: string | null; invite_id: string | null; invite_label: string | null; group_tag: string | null; archived_at: string | null; previous_report_id: string | null; attempt: number; gray: string | null; decision: Decision | null; deadline_at: string | null; retake_open: boolean };
type Program = { id: string; name_ar: string; cefr_level: string | null; seats: number | null; approved: number; remaining: number | null; open: boolean };
type Section = { id: string; program: string; code: string; name: string; level: string | null; capacity: number; filled: number };
const LEVELS = ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
const LV: Record<string, string> = { PRE_A1: 'ما قبل A1', A1: 'A1', A2: 'A2', B1: 'B1', B2: 'B2', C1: 'C1', C2: 'C2' };
const CONF: Record<string, string> = { high: 'عالية', medium: 'متوسطة', border: 'على الحدّ' };
const fmt = (d: string | null | undefined) => (d ? new Date(d).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const hoursLeft = (d: string | null) => (d ? Math.max(0, Math.round((new Date(d).getTime() - Date.now()) / 3600_000)) : null);

export default function Ledger({ auth }: { auth: () => Promise<Record<string, string>> }) {
  const [f, setF] = useState({ from: '', to: '', invite: '', tag: '', level: '', status: 'active', decision: 'all', q: '' });
  const [rows, setRows] = useState<Row[]>([]); const [counts, setCounts] = useState<any>({}); const [canDelete, setCanDelete] = useState(false); const [auto, setAuto] = useState<{ placed: number; review: number } | null>(null);
  const [programs, setPrograms] = useState<Program[]>([]); const [sections, setSections] = useState<Section[]>([]); const [invites, setInvites] = useState<{ id: string; label_ar: string; hours: number | null; lp: Record<string, string> }[]>([]); const [dl, setDl] = useState<{ off: boolean; hours: string; lp: Record<string, string> } | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set()); const [pick, setPick] = useState<Record<string, { level: string; program: string }>>({}); const [view, setView] = useState<'list' | 'board'>('list'); const [laneProg, setLaneProg] = useState<Record<string, string>>({}); const [drag, setDrag] = useState<string | null>(null); const [over, setOver] = useState<string | null>(null);
  const [bulk, setBulk] = useState({ level: 'each', program: '', tag: '', reason: '', days: '30', note: '' });
  const [practiceRoom, setPracticeRoom] = useState<string | null>(null); /* م11: الوصول من إشعار «خطط مِران بانتظارك» */
  const [practice, setPractice] = useState<Record<string, { id: string; kind: string; status: string; status_ar: string; today: number; done: number; total: number; avg_delta: number | null; ready: string | null; units: string[] }>>({}); /* م11 مِران البداية */
  const [mailed, setMailed] = useState<Record<string, string>>({}); const [site, setSite] = useState<string | undefined>(undefined); /* P53-ب: علامة «أُرسلت» المحلية + أصل الموقع (بعد التحميل لتجنّب اختلاف الترطيب) */
  const [history, setHistory] = useState<any>(null); const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(''); const [showSections, setShowSections] = useState(false);
  const qs = useMemo(() => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(f)) if (v) p.set(k, v); return p.toString(); }, [f]);
  async function load() {
    const j = await fetch(`/api/admin/miaar/ledger?${qs}`, { headers: await auth(), cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (!j?.success) { setErr(j?.error || 'تعذّر تحميل السجلّ'); return; }
    setErr(''); setRows(j.rows); setCounts(j.counts); setCanDelete(!!j.can_delete); setAuto(j.auto || null); setSel(new Set()); setPractice(j.practice || {});
  }
  async function loadAux() {
    const H = await auth();
    const [p, i] = await Promise.all([fetch('/api/admin/miaar/ledger?programs=1', { headers: H, cache: 'no-store' }).then((r) => r.json()).catch(() => null), fetch('/api/admin/miaar', { headers: H, cache: 'no-store' }).then((r) => r.json()).catch(() => null)]);
    if (p?.success) { setPrograms(p.programs || []); setSections(p.sections || []); } if (i?.success) setInvites(((i.invites || []) as any[]).map((x) => ({ id: x.id, label_ar: x.label_ar, hours: x.decision_deadline_hours === null ? null : Number(x.decision_deadline_hours ?? 48), lp: (x.level_programs && typeof x.level_programs === 'object' ? x.level_programs : {}) as Record<string, string> })));
  }
  useEffect(() => { void load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);
  useEffect(() => { const inv = invites.find((x) => x.id === f.invite); setDl(inv ? { off: inv.hours === null, hours: String(inv.hours ?? 48), lp: { ...inv.lp } } : null); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.invite, invites]);
  async function saveDeadline() { if (!dl || !f.invite) return; const j = await post({ action: 'deadline', invite_id: f.invite, hours: dl.off ? null : Number(dl.hours), level_programs: dl.lp }); if (j) await loadAux(); }
  useEffect(() => { try { setMailed(readMailed(window.localStorage)); setSite(window.location.origin); } catch { /* بلا تخزين */ } }, []); /* P53-ب */
  useEffect(() => { void loadAux(); /* الوصول من التقارير/الدعوات بمرشّح جاهز: ?q=بريد · ?invite=معرّف · ?status= */
    try { const sp = new URLSearchParams(window.location.search); const next = { ...f }; let changed = false; for (const k of ['q', 'invite', 'status', 'tag', 'level', 'decision'] as const) { const v = sp.get(k); if (v) { (next as any)[k] = v; changed = true; } } if (changed) setF(next); const pr = sp.get('practice'); if (pr && /^[0-9a-zA-Z-]{2,40}$/.test(pr)) { setPracticeRoom(pr); if (!sp.get('decision')) setF({ ...next, decision: 'approved' }); } } catch { /* لا شيء */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function post(body: Record<string, unknown>, label = '') {
    setBusy(label || String(body.action)); setErr(''); setOk('');
    try { const j = await fetch('/api/admin/miaar/ledger', { method: 'POST', headers: await auth(), body: JSON.stringify(body) }).then((r) => r.json()); if (!j?.success) { setErr(j?.error || 'تعذّر الإجراء'); return null; } await load(); setOk(j.note_ar || 'تم'); return j; }
    catch { setErr('تعذّر الاتصال'); return null; } finally { setBusy(''); }
  }
  /* م11 «مِران البداية»: اعتماد خطّة تمرين (14 يومًا من أضعف وحدات مستوى الالتحاق) — بتوقيع إنسان؛ تُفتح للمتعلّم فورًا ويصله تنبيه */
  async function practiceApprove(ids: string[], label: string) {
    if (!ids.length) return; setBusy(label); setErr(''); setOk('');
    try { const j = await fetch('/api/admin/miaar/practice', { method: 'POST', headers: { ...(await auth()), 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approve_all', report_ids: ids }) }).then((r) => r.json());
      if (!j?.success) { setErr(j?.error || 'تعذّر اعتماد مِران'); return; } await load(); setOk(`مِران البداية: اعتُمدت ${j.done} خطّة${j.skipped ? ` · تُخطّي ${j.skipped} (لها خطّة أو غير مؤهّلة)` : ''}${j.errors?.length ? ` · ${j.errors.join(' · ')}` : ''}`); }
    catch { setErr('تعذّر الاتصال'); } finally { setBusy(''); }
  }
  async function practiceApproveRoom() {
    if (!practiceRoom || !window.confirm('اعتماد كل مسوَّدات مِران البداية لهذه الشعبة؟')) return; setBusy('practice-room'); setErr(''); setOk('');
    try { const j = await fetch('/api/admin/miaar/practice', { method: 'POST', headers: { ...(await auth()), 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approve_all', classroom_id: practiceRoom }) }).then((r) => r.json());
      if (!j?.success) { setErr(j?.error || 'تعذّر'); return; } await load(); setOk(`مِران البداية للشعبة: اعتُمدت ${j.done} خطّة${j.skipped ? ` · تُخطّي ${j.skipped}` : ''}`); setPracticeRoom(null); }
    catch { setErr('تعذّر الاتصال'); } finally { setBusy(''); }
  }
  const decidedSel = [...sel].filter((id) => { const r = rows.find((x) => x.id === id); const pr = practice[id]; return r?.decision?.status === 'approved' && (!pr || pr.status === 'draft' || pr.status === 'cancelled'); });
  const ids = [...sel]; const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pk = (r: Row) => pick[r.id] || { level: r.decision?.level || r.entry, program: r.decision?.program_id || '' };
  useEffect(() => { try { const v = window.localStorage.getItem('athar:lg-view'); if (v === 'board' || v === 'list') setView(v); } catch { /* لا تخزين */ } }, []);
  function switchView(v: 'list' | 'board') { setView(v); try { window.localStorage.setItem('athar:lg-view', v); } catch { /* لا تخزين */ } }
  const setLevel = (r: Row, level: string) => setPick((pk0) => ({ ...pk0, [r.id]: { ...(pk0[r.id] || { level: r.entry, program: r.decision?.program_id || '' }), level } }));
  /* برنامج المسار الافتراضي: خريطة الدعوة المختارة ← أول برنامج مفتوح بالمستوى نفسه */
  const laneDefault = (lv: string) => { const inv = invites.find((x) => x.id === f.invite); if (inv?.lp?.[lv]) return inv.lp[lv]; const pr = programs.find((p) => p.cefr_level === lv && p.open && p.remaining !== 0); return pr ? pr.id : ''; };
  const laneProgram = (lv: string) => (laneProg[lv] !== undefined ? laneProg[lv] : laneDefault(lv));
  const boardRows = rows.filter((r) => !r.archived_at && !(r.decision && r.decision.status === 'approved'));
  const laneOf = (r: Row) => pk(r).level;
  async function decideLane(lv: string) { const ids0 = boardRows.filter((r) => laneOf(r) === lv).map((r) => r.id); if (!ids0.length) return; await post({ action: 'decide', report_ids: ids0, level: lv, program_id: laneProgram(lv) || null }, `lane-${lv}`); }
  function moveLevel(r: Row, dir: 1 | -1) { const i = LEVELS.indexOf(laneOf(r) as any); const j = Math.min(LEVELS.length - 1, Math.max(0, i + dir)); setLevel(r, LEVELS[j]); }
  async function decideOne(r: Row) { const p = pk(r); await post({ action: 'decide', report_ids: [r.id], level: p.level, program_id: p.program || null }, `decide-${r.id}`); }
  async function delOne(r: Row) { if (!window.confirm(`حذف نتيجة ${r.name} (${r.email}) نهائيًّا؟ لا سلّة محذوفات — الحذف فوري ويُقيَّد في درع أَثَر.`)) return; await post({ action: 'delete', ids: [r.id] }, `delete-${r.id}`); }
  async function delBulk() { if (!ids.length) return; const typed = window.prompt(`ستُحذف ${ids.length} نتيجة نهائيًّا بلا سلّة. صدّرت CSV أولًا؟\nللتأكيد اكتب العدد: ${ids.length}`); if (typed === null) return; await post({ action: 'delete', ids, confirm: typed }, 'delete-bulk'); }
  async function archiveFiltered() { if (!window.confirm(`أرشفة كل النتائج المطابقة للمرشّحات الحالية (${rows.length} ظاهرة)؟ البطاقات تبقى تعمل بشارة «نتيجة مؤرشفة».`)) return; await post({ action: 'archive', filter: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) }, 'archive-filter'); }
  async function openHistory(email: string) { const j = await fetch(`/api/admin/miaar/ledger?email=${encodeURIComponent(email)}`, { headers: await auth(), cache: 'no-store' }).then((r) => r.json()).catch(() => null); if (j?.success) setHistory(j.history); else setErr(j?.error || 'تعذّر فتح سجلّ المتقدّم'); }
  /* P53-ب: مسوَّدات البريد اليدوي — رسالة لكل طالب وحده */
  const mailRows = (sel.size ? rows.filter((r) => sel.has(r.id)) : rows).filter((r) => r.code);
  function mailOne(r: Row) { if (!r.code) return; setMailed(markMailed(window.localStorage, r.code)); }
  function unmail(r: Row) { if (!r.code) return; setMailed(markMailed(window.localStorage, r.code, new Date(), false)); }
  async function copyMails() {
    const { text, count, skipped } = bulkMailText(mailRows.map((r) => ({ name: r.name, email: r.email, code: r.code, demonstrated: r.demonstrated, program_name: r.decision?.program_name || null, classroom: r.decision?.classroom || null })), { site });
    if (!count) { setErr('لا نتائج برمز لنسخ رسائلها'); return; }
    try { await navigator.clipboard.writeText(text); setErr(''); setOk(`نُسخت ${count} رسالة جاهزة — الصقها في بريدك رسالةً لكل طالب على حدة (لا BCC)${skipped ? ` · تُخطّي ${skipped} بلا رمز` : ''}`); }
    catch { setErr('تعذّر النسخ إلى الحافظة — افتح رسالة كل طالب من زرّ «أرسل من بريدك»'); }
  }
  const csvHref = `/api/admin/miaar/ledger?csv=1&${qs}`;
  async function downloadCsv() { const r = await fetch(csvHref, { headers: await auth(), cache: 'no-store' }); if (!r.ok) { setErr('تعذّر التصدير'); return; } const b = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `miaar-ledger-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  const progLabel = (p: Program) => `${p.name_ar}${p.cefr_level ? ` · ${LV[p.cefr_level] || p.cefr_level}` : ''}${p.remaining !== null ? ` · متبقٍّ ${p.remaining}` : ''}`;
  return (
    <div className="lg" data-testid="mi-ledger">
      <style>{CSS}</style>
      {err && <div className="am-err" role="alert">{err}</div>}{ok && <div className="am-ok" role="status" data-testid="lg-ok">{ok}</div>}
      {practiceRoom && <div className="lg-prbar" data-testid="lg-practice-room"><b>💪 خطط «مِران البداية» بانتظار توقيعك</b> — اقترحها النظام من خريطة التشخيص لطلاب الشعبة. راجع كل صفّ (زرّ «اعتمد مِران البداية») أو اعتمدها دفعة واحدة. <button type="button" className="am-btn lg-go" disabled={!!busy} onClick={() => void practiceApproveRoom()} data-testid="lg-practice-room-go">اعتمد مسوَّدات الشعبة</button></div>}
      <div className="mm-cards lg-cards">
        <div className="mm-card navy"><span>نتائج نشطة</span><b data-testid="lg-active">{counts.active ?? 0}</b><small>في السجلّ الآن</small></div>
        <div className="mm-card teal"><span>بلا قرار</span><b data-testid="lg-undecided">{counts.undecided ?? 0}</b><small>{counts.due ? `منها ${counts.due} حلّت مهلتها` : 'ضمن المهلة'}</small></div>
        <div className="mm-card gold"><span>قرار يحتاج إنسانًا</span><b data-testid="lg-review">{counts.review ?? 0}</b><small>المنطقة الرمادية — لا تُسكَّن تلقائيًّا</small></div>
        <div className="mm-card"><span>مؤرشفة</span><b>{counts.archived ?? 0}</b><small>بطاقاتها تعمل بشارة</small></div>
      </div>
      {auto && (auto.placed > 0 || auto.review > 0) && <p className="mm-note lg-auto" data-testid="lg-auto">عند فتح السجلّ: سُكِّن تلقائيًّا {auto.placed} بعد انقضاء المهلة، وأُحيل {auto.review} إلى إنسان.</p>}
      <section className="am-card lg-filters" data-testid="lg-filters" aria-label="المرشّحات">
        <div className="lg-frow">
          <label>من<input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
          <label>إلى<input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
          <label>الدعوة<select value={f.invite} onChange={(e) => setF({ ...f, invite: e.target.value })} data-testid="lg-invite"><option value="">الكل</option>{invites.map((i) => <option key={i.id} value={i.id}>{i.label_ar}</option>)}</select></label>
          <label>المستوى<select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="">الكل</option>{LEVELS.map((l) => <option key={l} value={l}>{LV[l]}</option>)}</select></label>
          <label>الحالة<select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} data-testid="lg-status"><option value="active">نشطة</option><option value="archived">مؤرشفة</option><option value="all">الكل</option></select></label>
          <label>القرار<select value={f.decision} onChange={(e) => setF({ ...f, decision: e.target.value })} data-testid="lg-decision"><option value="all">الكل</option><option value="none">بلا قرار</option><option value="review">يحتاج إنسانًا</option><option value="approved">معتمد</option><option value="auto">تلقائي</option></select></label>
          <label>الوسم<input value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} placeholder="مثل: دفعة-يناير" /></label>
          <label>البريد<input dir="ltr" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="بحث" data-testid="lg-q" /></label>
        </div>
        <div className="lg-fact">
          <button type="button" className="am-btn ghost" onClick={() => void downloadCsv()} data-testid="lg-csv"><Icon name="download" />صدّر CSV أولًا</button>
          <button type="button" className="am-btn ghost" onClick={() => setShowSections((v) => !v)} data-testid="lg-sections-toggle"><Icon name="table" />توزيع الشُّعب</button>
          <button type="button" className="am-btn ghost" onClick={() => void copyMails()} disabled={!mailRows.length} data-testid="lg-mail-copy" data-n={mailRows.length} title="قبل تفعيل البريد الآلي: ينسخ رسالة جاهزة لكل طالب (إلى · الموضوع · النصّ · رابط بطاقته) لتلصقها في بريدك — رسالة لكل طالب وحده"><Icon name="mail" />نسخ الرسائل الجاهزة ({mailRows.length}{sel.size ? ' محدَّد' : ''})</button>
          <button type="button" className="am-btn ghost" onClick={() => void archiveFiltered()} disabled={!rows.length || !!busy} data-testid="lg-archive-filter">أرشفة كل المطابق للمرشّحات</button>
        </div>
      </section>
      {dl && f.invite && <section className="am-card lg-dl" data-testid="lg-deadline"><h3>مهلة القرار لهذه الدعوة <small>إن لم يقرّر إنسان خلالها يُسكَّن المتقدّم على توصية مِعيار ويُربط ببرنامجه — عدا «المنطقة الرمادية» فتبقى لإنسان</small></h3>
        <div className="lg-frow">
          <label>المهلة بالساعات<input type="number" min={1} max={720} value={dl.hours} disabled={dl.off} onChange={(e) => setDl({ ...dl, hours: e.target.value })} data-testid="lg-dl-hours" /></label>
          <label className="lg-dl-off"><span>بلا تسكين تلقائي</span><input type="checkbox" checked={dl.off} onChange={(e) => setDl({ ...dl, off: e.target.checked })} data-testid="lg-dl-off" /><small>القرار لإنسان دائمًا</small></label>
          {LEVELS.map((lv) => <label key={lv}>{LV[lv]} ← برنامج<select value={dl.lp[lv] || ''} onChange={(e) => { const lp = { ...dl.lp }; if (e.target.value) lp[lv] = e.target.value; else delete lp[lv]; setDl({ ...dl, lp }); }} data-testid={`lg-dl-${lv}`}><option value="">برنامج الدعوة / أول برنامج مفتوح بمستواه</option>{programs.filter((p) => !p.cefr_level || p.cefr_level === lv).map((p) => <option key={p.id} value={p.id}>{p.name_ar}</option>)}</select></label>)}
        </div>
        <div className="lg-fact"><button type="button" className="am-btn" onClick={() => void saveDeadline()} disabled={!!busy || (!dl.off && !(Number(dl.hours) >= 1 && Number(dl.hours) <= 720))} data-testid="lg-dl-save"><Icon name="check" />احفظ المهلة</button><small className="lg-dl-note">خريطة «المستوى ← البرنامج» اختيارية؛ بلا خريطة يُستعمل برنامج الدعوة ثم أول برنامج عامّ مفتوح بالمستوى نفسه.</small></div>
      </section>}
      {showSections && <section className="am-card" data-testid="lg-sections"><h3>توزيع الشُّعب <small>السعة الحيّة لكل شعبة مفتوحة — إلى هنا تذهب القرارات</small></h3>
        {!sections.length ? <div className="am-empty">لا شُعب مفتوحة بعد. تُنشأ الشعبة تلقائيًّا بمستوى المتقدّم عند أول تسكين في برنامج بلا شُعب.</div> : <div className="lg-secs">{sections.map((s) => { const pct = Math.min(100, Math.round(s.filled / Math.max(1, s.capacity) * 100)); return <div key={s.id} className={`lg-sec${pct >= 100 ? ' full' : ''}`}><b>{s.name}</b><small>{s.program}{s.level ? ` · ${LV[s.level] || s.level}` : ' · بلا مستوى'}</small><div className="lg-bar" aria-label={`${s.filled} من ${s.capacity}`}><i style={{ width: `${pct}%` }} /></div><span>{s.filled} / {s.capacity}</span></div>; })}</div>}
      </section>}
      {ids.length > 0 && <section className="am-card lg-bulk" data-testid="lg-bulk" aria-label="إجراءات على المحدّد">
        <b>{ids.length} محدّدة</b>
        <label>المستوى<select value={bulk.level} onChange={(e) => setBulk({ ...bulk, level: e.target.value })} data-testid="lg-bulk-level"><option value="each">كلٌّ بحسب نتيجته</option>{LEVELS.map((l) => <option key={l} value={l}>{LV[l]}</option>)}</select></label>
        <label>البرنامج<select value={bulk.program} onChange={(e) => setBulk({ ...bulk, program: e.target.value })} data-testid="lg-bulk-program"><option value="">بلا تسجيل</option>{programs.map((p) => <option key={p.id} value={p.id}>{progLabel(p)}</option>)}</select></label>
        <button type="button" className="am-btn" disabled={!!busy} onClick={() => void post({ action: 'decide', report_ids: ids, level: bulk.level, program_id: bulk.program || null }, 'decide-bulk')} data-testid="lg-bulk-decide">اعتمد التسكين</button>
        <span className="lg-sep" />
        <button type="button" className="am-btn ghost" disabled={!!busy} onClick={() => void post({ action: 'archive', ids }, 'archive-bulk')} data-testid="lg-bulk-archive">أرشفة</button>
        <button type="button" className="am-btn ghost" disabled={!!busy} onClick={() => void post({ action: 'unarchive', ids }, 'unarchive-bulk')}>إلغاء الأرشفة</button>
        <label>وسم<input value={bulk.tag} onChange={(e) => setBulk({ ...bulk, tag: e.target.value })} placeholder="اسم الشعبة" data-testid="lg-bulk-tag" /></label>
        <button type="button" className="am-btn ghost" disabled={!!busy} onClick={() => void post({ action: 'tag', ids, tag: bulk.tag }, 'tag-bulk')} data-testid="lg-bulk-tag-go">وسم الشعبة</button>
        <span className="lg-sep" />
        <label>سبب الإعادة<input value={bulk.reason} onChange={(e) => setBulk({ ...bulk, reason: e.target.value })} placeholder="مثل: بعد نهاية البرنامج" /></label>
        <label>صالح (يومًا)<input type="number" min={1} max={365} value={bulk.days} onChange={(e) => setBulk({ ...bulk, days: e.target.value })} className="lg-num" /></label>
        <button type="button" className="am-btn ghost" disabled={!!busy} onClick={() => void post({ action: 'retake', report_ids: ids, reason: bulk.reason, days: bulk.days }, 'retake-bulk')} data-testid="lg-bulk-retake">السماح بالإعادة للمجموعة</button>
        {canDelete && <><span className="lg-sep" /><button type="button" className="am-btn danger" disabled={!!busy} onClick={() => void delBulk()} data-testid="lg-bulk-delete">حذف المحدّد نهائيًّا</button></>}
      </section>}
      <section className="am-card">
        <div className="lg-h3"><h3>السجلّ <small>{rows.length} نتيجة بحسب المرشّحات</small></h3>
          <div className="lg-views" role="tablist" aria-label="طريقة العرض">
            <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => switchView('list')} data-testid="lg-view-list"><Icon name="table" />القائمة</button>
            <button type="button" role="tab" aria-selected={view === 'board'} className={view === 'board' ? 'on' : ''} onClick={() => switchView('board')} data-testid="lg-view-board"><Icon name="dashboard" />لوحة التسكين{boardRows.length ? <i>{boardRows.length}</i> : null}</button>
          </div></div>
        {!rows.length ? <div className="am-empty" data-testid="lg-empty">لا نتائج تطابق المرشّحات.</div> : view === 'board' ? <div className="lg-board" data-testid="lg-board">
          <p className="lg-bnote">اسحب بطاقة المتقدّم إلى مسار آخر لتغيير مستواه (أو استعمل سهمَي البطاقة)؛ المسار الذهبي المنقّط هو توصية مِعيار. اختر برنامج المسار ثم «اعتمد المسار» ليُسجَّل الجميع فيه كلٌّ في شعبته.</p>
          {!boardRows.length ? <div className="am-empty">لا نتائج بانتظار قرار في هذه المرشّحات — كلّ شيء محسوم أو مؤرشف.</div> : <div className="lg-lanes">
            {LEVELS.map((lv) => { const cards = boardRows.filter((r) => laneOf(r) === lv); const pr = programs.find((x) => x.id === laneProgram(lv)); return <section key={lv} className={`lg-lane lv-${lv}${over === lv ? ' over' : ''}`} data-testid={`lg-lane-${lv}`} onDragOver={(e) => { e.preventDefault(); if (over !== lv) setOver(lv); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); const id = drag || e.dataTransfer.getData('text/plain'); const r = rows.find((x) => x.id === id); if (r) setLevel(r, lv); setDrag(null); setOver(null); }}>
              <header><b>{LV[lv]}</b><span>{cards.length}</span></header>
              <div className="lg-lane-prog"><select aria-label={`برنامج مسار ${LV[lv]}`} value={laneProgram(lv)} onChange={(e) => setLaneProg({ ...laneProg, [lv]: e.target.value })} data-testid={`lg-lane-prog-${lv}`}><option value="">بلا تسجيل</option>{programs.map((p) => <option key={p.id} value={p.id} disabled={p.remaining === 0}>{progLabel(p)}</option>)}</select>{pr && pr.remaining !== null && <small>{pr.remaining} مقعدًا</small>}</div>
              <div className="lg-cards-col">{cards.map((r) => { const ov = lv !== r.entry; return <div key={r.id} className={`lg-cardp${ov ? ' ovr' : ''}${r.gray ? ' gray' : ''}${drag === r.id ? ' dragging' : ''}`} draggable onDragStart={(e) => { setDrag(r.id); e.dataTransfer.setData('text/plain', r.id); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { setDrag(null); setOver(null); }} data-testid="lg-cardp" data-level={lv}>
                <div className="lg-cardp-h"><button type="button" className="lg-name" onClick={() => void openHistory(r.email)}>{r.name}</button><span className="lg-cardp-mv"><button type="button" aria-label="مستوى أدنى" onClick={() => moveLevel(r, -1)} disabled={lv === LEVELS[0]} data-testid="lg-mv-down">−</button><button type="button" aria-label="مستوى أعلى" onClick={() => moveLevel(r, 1)} disabled={lv === LEVELS[LEVELS.length - 1]} data-testid="lg-mv-up">+</button></span></div>
                <small>{r.percent !== null ? `${r.percent}%` : '—'} · ثقة {CONF[r.confidence] || r.confidence}{r.attempt > 1 ? ` · المحاولة ${r.attempt}` : ''}</small>
                {ov ? <small className="lg-ovr">يدوي بدل {LV[r.entry]} (توصية مِعيار)</small> : <small className="lg-rec">توصية مِعيار</small>}
                {r.gray && <small className="lg-grayr">{r.gray}</small>}
              </div>; })}{!cards.length && <div className="lg-lane-empty">أفلِت هنا</div>}</div>
              <button type="button" className="am-btn lg-go lg-lane-go" disabled={!!busy || !cards.length} onClick={() => void decideLane(lv)} data-testid={`lg-lane-go-${lv}`}><Icon name="check" />اعتمد المسار{cards.length ? ` (${cards.length})` : ''}</button>
            </section>; })}
          </div>}
        </div> : <div className="lg-list">
          <div className="lg-lhead"><label><input type="checkbox" aria-label="تحديد الكل" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} data-testid="lg-check-all" /> تحديد الكل</label><span>{sel.size ? `${sel.size} محدَّد` : 'سُلَّم المستوى: الحلقة الذهبية = توصية مِعيار، والممتلئ = قرارك'}</span>{decidedSel.length > 0 && <button type="button" className="am-btn lg-go" disabled={!!busy} onClick={() => { if (window.confirm(`اعتماد مِران البداية لـ ${decidedSel.length} متعلّمًا مسكَّنًا؟ تُفتح لهم خطّة 14 يومًا اليوم.`)) void practiceApprove(decidedSel, 'practice-all'); }} data-testid="lg-practice-all">💪 اعتمد مِران البداية للمحدّدين ({decidedSel.length})</button>}</div>
          {rows.map((r) => { const p = pk(r); const d = r.decision; const left = hoursLeft(r.deadline_at); const gray = d?.gray_reason || (!d && r.gray); const ovr = p.level !== r.entry; return <article key={r.id} className={`lg-row${r.archived_at ? ' arch' : ''}${d?.status === 'review' || (!d && r.gray) ? ' gray' : ''}${sel.has(r.id) ? ' sel' : ''}`} data-testid="lg-row" data-email={r.email}>
            <div className="lg-top">
              <input type="checkbox" className="lg-cb" aria-label={`تحديد ${r.name}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} data-testid="lg-check" />
              <div className={`lg-coin lv-${r.demonstrated}`} title={`المستوى المثبت ${LV[r.demonstrated]}`}><b>{LV[r.demonstrated]}</b><small>مثبت</small></div>
              <div className="lg-who">
                <div className="lg-who1"><button type="button" className="lg-name" onClick={() => void openHistory(r.email)} data-testid="lg-history-open">{r.name}</button><small dir="ltr">{r.email}</small>{r.code && <a className="lg-cardlink" href={`/miaar/result/${r.code}`} target="_blank" rel="noreferrer" title="فتح البطاقة العلنية"><Icon name="link" /><span dir="ltr">{r.code}</span></a>}</div>
                <div className="lg-meta"><span>التحاق {LV[r.entry]}</span><span>{r.percent !== null ? `${r.percent}%` : '—'}</span><span>ثقة {CONF[r.confidence] || r.confidence}</span>{r.form_code && <span dir="ltr">{r.form_code}</span>}<span>{fmt(r.taken_at)}</span></div>
                {(r.attempt > 1 || r.invite_label || r.group_tag || r.retake_open) && <div className="lg-chips">{r.attempt > 1 && <span className="lg-chip teal" title="محاولة لاحقة — تقرير المقارنة في م5-ب">المحاولة {r.attempt}</span>}{r.invite_label && <span className="lg-chip">{r.invite_label}</span>}{r.group_tag && <span className="lg-chip">#{r.group_tag}</span>}{r.retake_open && <span className="lg-chip gold">إذن إعادة مفتوح</span>}</div>}
              </div>
              <div className="lg-state">
                {r.archived_at ? <span className="lg-st arch">مؤرشفة</span> : d ? <span className={`lg-st ${d.status}`}>{d.status === 'review' ? 'يحتاج إنسانًا' : d.source === 'auto' ? 'سُكِّن تلقائيًّا' : 'معتمد'}</span> : <span className="lg-st none">بلا قرار<small> · {left === null ? 'بلا تسكين تلقائي' : left === 0 ? 'حلّت المهلة' : `${left} س متبقية`}</small></span>}
                {gray && <small className="lg-grayr" data-testid="lg-gray">{gray}</small>}
              </div>
              <div className="lg-tools" role="group" aria-label={`إجراءات ${r.name}`}>
                {r.code && <a className="lg-tool" href={`/miaar/result/${r.code}`} target="_blank" rel="noreferrer" title="فتح البطاقة العلنية للمتقدّم"><Icon name="link" /><span>البطاقة</span></a>}
                {r.code && (() => { const dr = resultMailDraft({ name: r.name, email: r.email, code: r.code, demonstrated: r.demonstrated, program_name: d?.program_name || null, classroom: d?.classroom || null }, { site }); const m = mailed[r.code]; return dr ? <a className={`lg-tool${m ? ' done' : ''}`} href={dr.mailto} onClick={() => mailOne(r)} onContextMenu={m ? (e) => { e.preventDefault(); unmail(r); } : undefined} data-testid="lg-mail" data-mailed={m ? '1' : '0'} title={m ? `فُتحت رسالتها من بريدك ${fmt(m)} — انقر لإعادة الفتح، أو بالزرّ الأيمن لإزالة العلامة` : 'يفتح رسالة جاهزة في بريدك (الموضوع + النصّ + رابط بطاقته) — قبل تفعيل البريد الآلي'}><Icon name="mail" /><span>{m ? 'أُرسلت ✓' : 'من بريدك'}</span></a> : null; })()}
                <button type="button" className="lg-tool" disabled={!!busy} onClick={() => void post({ action: r.archived_at ? 'unarchive' : 'archive', ids: [r.id] }, `arch-${r.id}`)} data-testid="lg-archive" title={r.archived_at ? 'إلغاء الأرشفة — تعود إلى السجلّ النشط' : 'أرشفة — تختفي من السجلّ النشط وتبقى بطاقتها تعمل'}><Icon name="folder" /><span>{r.archived_at ? 'استرجاع' : 'أرشفة'}</span></button>
                <button type="button" className="lg-tool" disabled={!!busy || r.retake_open} onClick={() => void post({ action: 'retake', report_ids: [r.id], reason: 'إذن فردي من السجلّ', days: 30 }, `retake-${r.id}`)} data-testid="lg-retake" title={r.retake_open ? 'إذن الإعادة مفتوح بالفعل' : 'السماح بإعادة الاختبار (30 يومًا) — تُربط المحاولة الجديدة بهذه'}><Icon name="refresh" /><span>{r.retake_open ? 'مأذونة' : 'إعادة'}</span></button>
                {canDelete && <button type="button" className="lg-tool danger" disabled={!!busy} onClick={() => void delOne(r)} data-testid="lg-delete" title="حذف نهائي — فوري بلا سلّة محذوفات"><Icon name="trash" /><span>حذف</span></button>}
              </div>
            </div>
            <div className="lg-bot">
              {d && d.status === 'approved' ? <div className="lg-decided" data-testid="lg-decided"><Icon name="check" /><b>{LV[d.level || ''] || '—'}</b>{d.level && d.level !== r.entry && <small className="lg-ovr">يدوي بدل {LV[r.entry]}</small>}<span className="lg-arrow">←</span><span>{d.program_name ? d.program_name : 'بلا تسجيل'}{d.classroom ? ` · شعبة ${d.classroom}` : ''}</span><small className="lg-dim">{d.source === 'auto' ? 'تلقائي' : 'إنسان'} · {fmt(d.decided_at)}</small><button type="button" className="lg-link" onClick={() => void post({ action: 'decision_clear', report_id: r.id }, `clear-${r.id}`)}>تغيير</button>{(() => { const pr = practice[r.id]; if (pr && pr.status !== 'draft' && pr.status !== 'cancelled') return <span className={`lg-pr ${pr.status}`} data-testid="lg-practice" data-status={pr.status} title={pr.units.join(' · ')}>💪 مِران {pr.status === 'done' ? 'اكتمل' : `يوم ${pr.today}/${pr.total}`} · {pr.done}/{pr.total}{typeof pr.avg_delta === 'number' ? ` · ${pr.avg_delta > 0 ? '+' : ''}${pr.avg_delta}` : ''}{pr.ready === 'ready' ? ' · جاهز لأول درس' : ''}</span>;
                  if (r.entry === 'PRE_A1' || (d?.level && d.level === 'PRE_A1')) return null; /* دون A1: لا وحدات منهج بعد */
                  return <button type="button" className="lg-link lg-pr-go" disabled={!!busy || !!r.archived_at} onClick={() => void practiceApprove([r.id], `practice-${r.id}`)} data-testid="lg-practice-go" title={pr ? `مسوَّدة جاهزة: ${pr.units.join(' · ')}` : 'يقترح النظام الوحدات من خريطة التشخيص'}>💪 {pr ? 'اعتمد مِران البداية (مسوَّدة جاهزة)' : 'مِران البداية'}</button>; })()}</div>
                : <div className="lg-pick" data-testid="lg-pick">
                  <div className="lg-ladder" role="radiogroup" aria-label="مستوى التسكين" data-testid="lg-level" data-value={p.level} data-rec={r.entry}>{LEVELS.map((l, i) => <button key={l} type="button" role="radio" aria-checked={p.level === l} className={`${p.level === l ? 'on' : ''}${l === r.entry ? ' rec' : ''}${(i < LEVELS.indexOf(p.level as any) && i >= LEVELS.indexOf(r.entry as any)) || (i > LEVELS.indexOf(p.level as any) && i <= LEVELS.indexOf(r.entry as any)) ? ' path' : ''}`} title={l === r.entry ? `${LV[l]} — توصية مِعيار` : LV[l]} onClick={() => setLevel(r, l)} data-testid={`lg-lv-${l}`}>{LV[l]}</button>)}</div>
                  <span className="lg-arrow" aria-hidden="true">←</span>
                  <select aria-label="البرنامج" value={p.program} onChange={(e) => setPick({ ...pick, [r.id]: { ...p, program: e.target.value } })} data-testid="lg-program"><option value="">بلا تسجيل في برنامج</option>{programs.map((pr) => <option key={pr.id} value={pr.id} disabled={pr.remaining === 0}>{progLabel(pr)}</option>)}</select>
                  <button type="button" className="am-btn lg-go" disabled={!!busy || !!r.archived_at} onClick={() => void decideOne(r)} data-testid="lg-decide"><Icon name="check" />اعتماد</button>
                  <small className={ovr ? 'lg-ovr' : 'lg-rec'}>{ovr ? `تسكين يدوي: ${LV[p.level]} بدل ${LV[r.entry]}` : 'على توصية مِعيار'}</small>
                </div>}
            </div>
          </article>; })}
        </div>}
        <p className="mm-note">الأرشفة تخفي النتيجة من السجلّ النشط وتبقي بطاقتها العلنية تعمل بشارة «نتيجة مؤرشفة». الحذف فوري بلا سلّة محذوفات ويُقيَّد في «درع أَثَر»؛ لذلك «صدّر CSV أولًا». التسكين التلقائي يعمل بعد مهلة الدعوة (48 ساعة افتراضًا، تُضبط من الدعوات) ولا يمسّ المنطقة الرمادية.</p>
      </section>
      {history && <div className="lg-modal" role="dialog" aria-modal="true" aria-label="سجلّ المتقدّم" data-testid="lg-history" onClick={() => setHistory(null)}><div className="lg-mcard" onClick={(e) => e.stopPropagation()}>
        <div className="lg-mhead"><div><h3>سجلّ المتقدّم</h3><p>{history.name} · <span dir="ltr">{history.email}</span></p></div><button type="button" className="am-btn ghost small" onClick={() => setHistory(null)}>إغلاق</button></div>
        <h4>المحاولات ({history.attempts.length})</h4>
        <ol className="lg-tl">{history.attempts.map((a: any) => <li key={a.id}><b>المحاولة {a.attempt}</b> · {fmt(a.taken_at)} · {LV[a.demonstrated]} مثبت / التحاق {LV[a.entry]} · {a.percent ?? '—'}%{a.archived_at ? ' · مؤرشفة' : ''}{a.previous_report_id ? ' · مربوطة بسابقتها' : ''}{a.decision ? ` · قرار: ${a.decision.status === 'review' ? 'يحتاج إنسانًا' : LV[a.decision.level] || a.decision.level}${a.decision.program ? ` (${a.decision.program}${a.decision.classroom ? ` · ${a.decision.classroom}` : ''})` : ''}` : ''}{a.code && <> · <a href={`/miaar/result/${a.code}`} target="_blank" rel="noreferrer" dir="ltr">{a.code}</a></>}</li>)}</ol>
        {history.attempts.length > 1 && <p className="mm-note">تقرير المقارنة («الاختبار الأول بتاريخ… والثاني بتاريخ…») وحكم النموّ وشهادته: <a href={`/admin/miaar/growth?email=${encodeURIComponent(history.email)}`} data-testid="lg-growth-link">افتح رحلة المتقدّم في «النموّ»</a>.</p>}
        <h4>أذون الإعادة ({history.grants.length})</h4>
        {!history.grants.length ? <p className="mm-note">لا أذون.</p> : <ul className="lg-tl">{history.grants.map((g: any) => <li key={g.id}>{fmt(g.created_at)} · {g.kind === 'group' ? 'جماعي' : g.kind === 'program_end' ? 'بعد البرنامج' : g.kind === 'auto_early' ? 'تلقائي — إنهاء مبكّر' : 'فردي'} · {g.used_at ? `استُهلك ${fmt(g.used_at)}` : g.revoked_at ? 'مسحوب' : g.open ? 'مفتوح' : 'منتهٍ'}{g.reason ? ` · ${g.reason}` : ''}{g.open && <> · <button type="button" className="lg-link" onClick={async () => { await post({ action: 'retake_revoke', email: history.email }, 'revoke'); await openHistory(history.email); }}>سحب</button></>}</li>)}</ul>}
        <h4>التسجيلات ({history.enrollments.length})</h4>
        {!history.enrollments.length ? <p className="mm-note">لا تسجيلات.</p> : <ul className="lg-tl">{history.enrollments.map((e: any) => <li key={e.id}>{e.program} · {e.status}{e.level ? ` · ${LV[e.level] || e.level}` : ''}{e.classroom ? ` · شعبة ${e.classroom}` : ''} · {fmt(e.created_at)}{e.source === 'miaar' ? ' · من مِعيار' : ''}</li>)}</ul>}
      </div></div>}
    </div>
  );
}

const CSS = `
.lg-cards{margin-bottom:12px}.lg-auto{margin:-4px 0 10px}
.lg-frow{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.lg-frow label,.lg-bulk label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:800;color:#5C4858}
.lg-frow input,.lg-frow select,.lg-bulk input,.lg-bulk select,.lg-pick select{border:1px solid var(--line,#EADFD6);border-radius:10px;padding:8px 10px;font:inherit;font-size:13px;background:#fff;min-height:38px}
.lg-fact{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.lg-dl{border-inline-start:4px solid var(--gold,#D9A866)}.lg-dl-off{align-items:flex-start}.lg-dl-off input{width:22px;height:22px;min-height:0}.lg-dl-note{align-self:center;font-size:12px;color:#8E7F8A}
.lg-bulk{display:flex;align-items:flex-end;gap:10px;flex-wrap:wrap;background:#FBF4EE;border-color:#D9CBC2}.lg-bulk>b{align-self:center;color:#3A1F36}.lg-sep{width:1px;height:28px;background:#D9CBC2;align-self:center}.lg-num{width:80px}
.am-wrap>*{min-width:0}.lg{min-width:0}
.lg-lhead{display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:12px;color:#8E7F8A;padding:2px 6px 8px}.lg-lhead label{display:flex;align-items:center;gap:6px;font-weight:800;color:#4A3645;cursor:pointer}
.lg-list{display:flex;flex-direction:column;gap:10px}
.lg-row{border:1px solid var(--line,#EADFD6);border-radius:16px;background:#fff;overflow:hidden;transition:box-shadow .15s,border-color .15s}.lg-row:hover{box-shadow:0 6px 18px rgba(42,22,38,.08)}.lg-row.sel{border-color:#D4614A;box-shadow:0 0 0 2px #FBEDE7}.lg-row.gray{background:#FBF4EE;border-color:#F1D9A8}.lg-row.arch{opacity:.72;background:#FBF4EE}
.lg-top{display:grid;grid-template-columns:auto auto minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:12px 14px}
.lg-cb{width:18px;height:18px;margin:0;accent-color:#D4614A}
.lg-coin{width:60px;height:60px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;background:#3A1F36;color:#fff;box-shadow:inset 0 0 0 3px #fff,0 0 0 2px #3A1F36}.lg-coin b{font-size:17px}.lg-coin small{font-size:9px;opacity:.85;margin-top:3px}
.lg-coin.lv-PRE_A1{background:#8E7F8A;box-shadow:inset 0 0 0 3px #fff,0 0 0 2px #8E7F8A}.lg-coin.lv-PRE_A1 b{font-size:11px;white-space:nowrap}.lg-coin.lv-A1,.lg-coin.lv-A2{background:#D4614A;box-shadow:inset 0 0 0 3px #fff,0 0 0 2px #D4614A}.lg-coin.lv-C1,.lg-coin.lv-C2{background:#D9A866;color:#2A1626;box-shadow:inset 0 0 0 3px #fff,0 0 0 2px #D9A866}
.lg-who{min-width:0;display:flex;flex-direction:column;gap:3px}.lg-who1{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.lg-who1 small{color:#8E7F8A;font-size:12px}
.lg-name{background:none;border:0;padding:0;font:inherit;font-size:15px;font-weight:900;color:#3A1F36;cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}
.lg-meta{display:flex;flex-wrap:wrap;gap:0 6px;font-size:12px;color:#5C4858}.lg-meta>*+*::before{content:"·";margin-inline-end:6px;color:#D9CBC2}.lg-meta a{color:#D4614A;font-weight:800}
.lg-chips{display:flex;gap:4px;flex-wrap:wrap}.lg-chip{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:800;background:#F6EBE0;color:#4A3645}.lg-chip.teal{background:#FBEDE7;color:#1F4F4A}.lg-chip.gold{background:#FBF4EE;color:#8A5A1E}
.lg-state{display:flex;flex-direction:column;align-items:flex-end;gap:4px;max-width:240px;text-align:end}.lg-st{display:inline-block;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:800;background:#F6EBE0;color:#4A3645;white-space:nowrap}.lg-st small{font-weight:700;color:#8E7F8A}.lg-st.approved{background:#FBEDE7;color:#1F4F4A}.lg-st.review{background:#FBF4EE;color:#8A5A1E}.lg-st.arch{background:#EADFD6;color:#5C4858}.lg-grayr{color:#8A5A1E;font-weight:800;font-size:11px;line-height:1.4}
.lg-h3{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.lg-h3 h3{margin:0}
.lg-views{display:inline-flex;border:1px solid var(--line,#EADFD6);border-radius:999px;padding:3px;background:#FBF4EE;gap:2px}.lg-views button{display:inline-flex;align-items:center;gap:6px;border:0;background:none;border-radius:999px;padding:6px 14px;font:inherit;font-size:13px;font-weight:800;color:#5C4858;cursor:pointer;min-height:34px}.lg-views button.on{background:#3A1F36;color:#fff}.lg-views i{font-style:normal;background:#D9A866;color:#2A1626;border-radius:999px;font-size:11px;padding:0 7px}
.lg-cardlink{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:800;color:#D4614A;text-decoration:none}.lg-cardlink:hover{text-decoration:underline}.lg-cardlink svg{width:12px;height:12px}
.lg-tools{display:inline-flex;gap:2px;background:#FBF4EE;border:1px solid var(--line,#EADFD6);border-radius:12px;padding:3px;align-self:center}.lg-tool{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:48px;height:44px;border:0;background:none;border-radius:9px;font:inherit;font-size:10px;font-weight:800;color:#5C4858;cursor:pointer;text-decoration:none;line-height:1}.lg-tool svg{width:15px;height:15px}.lg-tool:hover{background:#fff;color:#3A1F36;box-shadow:0 1px 3px rgba(42,22,38,.12)}.lg-tool:focus-visible{outline:2px solid #D4614A;outline-offset:1px}.lg-tool:disabled{opacity:.45;cursor:not-allowed}.lg-tool.danger{color:#B9544A}.lg-tool.danger:hover{background:#FBEDE7}.lg-tool.done{color:#1F4F4A;background:#FBEDE7}
.lg-ladder{display:inline-flex;align-items:center;gap:0;direction:rtl}.lg-ladder button{position:relative;min-width:40px;height:30px;border:1px solid #D9CBC2;background:#fff;color:#5C4858;font:inherit;font-size:12px;font-weight:800;cursor:pointer;padding:0 8px;margin-inline-start:-1px}.lg-ladder button:first-child{border-start-start-radius:999px;border-end-start-radius:999px;margin-inline-start:0}.lg-ladder button:last-child{border-start-end-radius:999px;border-end-end-radius:999px}.lg-ladder button:hover{background:#F6EBE0;z-index:1}
.lg-ladder button.rec{box-shadow:inset 0 0 0 2px #D9A866;color:#8A5A1E;z-index:1}.lg-ladder button.rec::after{content:"توصية";position:absolute;top:-9px;inset-inline-start:50%;transform:translateX(50%);font-size:9px;background:#D9A866;color:#2A1626;border-radius:999px;padding:0 5px;line-height:13px}
.lg-ladder button.path{background:#FBEDE7}.lg-ladder button.on{background:#D4614A;border-color:#D4614A;color:#fff;z-index:2}.lg-ladder button.on.rec{box-shadow:inset 0 0 0 2px #D9A866}
.lg-pick{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0;padding-top:6px}.lg-pick select{border:1px solid #D9CBC2;border-radius:10px;padding:5px 8px;font:inherit;font-size:13px;font-weight:800;background:#fff;min-height:32px;max-width:min(100%,250px)}.lg-arrow{color:#B3A5AE;font-weight:900}
.am-btn.lg-go{min-height:32px;padding:4px 14px;border-radius:10px;font-size:13px;background:#D4614A;border-color:#D4614A}.am-btn.lg-go:disabled{opacity:.5;cursor:not-allowed}.lg-ovr{color:#8A5A1E;font-weight:800;font-size:12px}.lg-rec{color:#8E7F8A;font-size:12px;font-weight:700}
.lg-prbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#FBEDE7;border:1px solid #BFE1DC;border-radius:12px;padding:10px 12px;margin:0 0 10px;font-size:13px}
.lg-pr{display:inline-flex;align-items:center;gap:4px;padding:2px 10px;border-radius:999px;background:#E6F3F1;color:#2F6B66;font-size:12px;font-weight:800}.lg-pr.done{background:#F6EBE0;color:#5C4858}.lg-pr-go{color:#D4614A}
.lg-decided{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:#1F4F4A;font-weight:800;min-width:0}.lg-decided b{font-size:16px}.lg-decided .lg-dim{color:#8E7F8A;font-weight:700;font-size:12px}.lg-decided .lg-ovr{background:#FBF4EE;border-radius:999px;padding:1px 8px;font-size:11px}
.lg-link{background:none;border:0;padding:0;font:inherit;font-size:12px;font-weight:800;color:#D4614A;cursor:pointer;text-decoration:underline}
.lg-bot{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 14px 10px;border-top:1px dashed var(--line,#EADFD6);background:#FBF4EE}.lg-row.gray .lg-bot{background:#FBF4EE}
.lg-board{display:flex;flex-direction:column;gap:10px}.lg-bnote{margin:0;font-size:12px;color:#8E7F8A}
.lg-lanes{display:grid;grid-template-columns:repeat(7,minmax(150px,1fr));gap:8px;overflow-x:auto;padding-bottom:6px}
.lg-lane{border:1px solid var(--line,#EADFD6);border-radius:14px;background:#FBF4EE;display:flex;flex-direction:column;gap:8px;padding:8px;min-height:260px;transition:background .15s,border-color .15s}.lg-lane.over{background:#FBEDE7;border-color:#D4614A;border-style:dashed}
.lg-lane header{display:flex;justify-content:space-between;align-items:center;font-weight:900;color:#3A1F36;padding:2px 4px}.lg-lane header span{background:#3A1F36;color:#fff;border-radius:999px;font-size:11px;padding:1px 8px}.lg-lane.lv-C1 header span,.lg-lane.lv-C2 header span{background:#D9A866;color:#2A1626}.lg-lane.lv-A1 header span,.lg-lane.lv-A2 header span{background:#D4614A}.lg-lane.lv-PRE_A1 header span{background:#8E7F8A}
.lg-lane-prog{display:flex;flex-direction:column;gap:2px}.lg-lane-prog select{width:100%;border:1px solid #D9CBC2;border-radius:8px;padding:4px 6px;font:inherit;font-size:11px;font-weight:800;background:#fff;min-height:30px}.lg-lane-prog small{font-size:11px;color:#1F4F4A;font-weight:800}
.lg-cards-col{display:flex;flex-direction:column;gap:6px;flex:1}.lg-lane-empty{border:1px dashed #D9CBC2;border-radius:10px;padding:14px;text-align:center;font-size:12px;color:#B3A5AE}
.lg-cardp{background:#fff;border:1px solid var(--line,#EADFD6);border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:3px;cursor:grab;box-shadow:0 1px 2px rgba(42,22,38,.06)}.lg-cardp:active{cursor:grabbing}.lg-cardp.dragging{opacity:.45}.lg-cardp.ovr{border-color:#D9A866;background:#FBF4EE}.lg-cardp.gray{border-inline-start:4px solid #D9A866}.lg-cardp small{font-size:11px;color:#5C4858}.lg-cardp .lg-rec{color:#B3A5AE}.lg-cardp .lg-name{font-size:13px}
.lg-cardp-h{display:flex;justify-content:space-between;align-items:center;gap:6px}.lg-cardp-mv{display:inline-flex;gap:2px}.lg-cardp-mv button{width:22px;height:22px;border-radius:6px;border:1px solid #D9CBC2;background:#fff;font:inherit;font-weight:900;cursor:pointer;line-height:1;color:#4A3645}.lg-cardp-mv button:disabled{opacity:.3;cursor:not-allowed}
.lg-lane-go{width:100%;justify-content:center}
.am-btn.danger{background:#fff;border-color:#F3C4B6;color:#B9544A}.am-btn.danger:hover{background:#FBEDE7}
.lg-secs{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}.lg-sec{border:1px solid var(--line,#EADFD6);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:4px}.lg-sec.full{border-color:#F3C4B6}.lg-sec small{color:#8E7F8A}.lg-bar{height:8px;border-radius:999px;background:#F6EBE0;overflow:hidden}.lg-bar i{display:block;height:100%;background:#D4614A}.lg-sec.full .lg-bar i{background:#B9544A}
.lg-modal{position:fixed;inset:0;background:rgba(42,22,38,.45);display:flex;align-items:center;justify-content:center;padding:16px;z-index:60}.lg-mcard{background:#fff;border-radius:16px;max-width:760px;width:100%;max-height:90vh;overflow:auto;padding:18px 20px}.lg-mhead{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.lg-mhead h3{margin:0}.lg-mhead p{margin:4px 0 0;color:#5C4858}.lg-mcard h4{margin:14px 0 6px;color:#3A1F36}.lg-tl{margin:0;padding-inline-start:18px;display:flex;flex-direction:column;gap:6px;color:#4A3645}
@media(max-width:760px){.lg-top{grid-template-columns:auto auto minmax(0,1fr);gap:8px;padding:10px}.lg-state{grid-column:1/-1;flex-direction:row;align-items:center;max-width:none;text-align:start;flex-wrap:wrap}.lg-tools{grid-column:1/-1;width:100%;justify-content:space-around}.lg-tool{flex:1}.lg-coin{width:48px;height:48px}.lg-coin b{font-size:14px}.lg-bot{padding:8px 10px}.lg-pick select{max-width:100%;flex:1}.lg-ladder{width:100%}.lg-ladder button{flex:1;min-width:0;padding:0 4px;font-size:11px}.lg-lanes{grid-template-columns:repeat(7,220px)}}
`;
