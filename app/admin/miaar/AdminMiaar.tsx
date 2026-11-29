'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * /admin/miaar[/invites|/bank] — «مِعيار — من أَثَر» للطاقم (م1)
 *  نظرة: آخر النتائج (بطاقة المستوى برمزها) · موافقات الإعادة. (مِعيار — من أَثَر مستقلّ تمامًا: لا استيراد ولا مزامنة مع أي مشروع خارجي — «الفصل» 2026-11-02)
 *  دعوات: جماعية (رمز قصير + QR + ملصق «امسح وحدّد مستواك») وشخصية (رابط برمز خاص لكل بريد) · تتبّع فُتح/بدأ/أنهى · توزيع المستويات
 *  البنك: تغطية مستوى×مهارة×نوع مقابل الخطة + محرّر البنك (م2-أ: البنود والمقاطع والصوت ومراجعة الدفعة)
 *  الذكاء الاصطناعي لا يقرّر هنا شيئًا.
 */
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '../../../lib/supabase/client';
import { RoomHead } from '../../components/RoomKit'; /* هـ-3 ي «عدّة الغرفة» */
import PortalAdminTabs from '../../components/PortalAdminTabs';
import { qrSvg } from '../../../lib/certificates/qr';
import { LEVELS, SKILLS, skillLabel, MIAAR_NAMES_AR, FLOOR_LEVEL, BANK_LEVEL_AR } from '../../../lib/miaar/registry';
import BankEditor from './BankEditor';
import FormBuilder from './FormBuilder';
import Balance from './Balance';
import Rating from './Rating'; /* م4-ب: غرفة التصحيح */
import Ledger from './Ledger'; /* م5-أ: سجلّ مِعيار */
import Growth from './Growth'; /* م5-ب: النموّ والمقارنة */
import ExitBoard from './ExitBoard'; /* م6 «عُبور»: لوحة نهاية المستوى */
import WitnessRoom from './WitnessRoom';
import Hall, { LiveBadge } from './Hall'; /* م8-ب */
import SyllabusMap from './SyllabusMap';
import IqraDesk from './IqraDesk'; /* اقْرَأْ ق1 */
import IqraQ2Desk from './IqraQ2Desk'; /* اقْرَأْ ق٢: طابور «أُنتج» للمصحّح */
import FormDesk from './FormDesk'; /* P68-ب «النموذج المثبَّت» */
import RulesEditor from './RulesEditor'; /* م8-ج: تعليمات الاختبار وإقرار الممتحن */ /* م8 «شاهِد»: غرفة الشاهد */
import ServiceInviteModal from '../../components/ServiceInviteModal'; /* م7 «عُبور للجهات»: خدمة الاختبار المعياري */
import { Icon } from '../../../lib/ui/icons';

const STAFF = ['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'PROGRAM_MANAGER', 'QUALITY_ANALYST'];
const LANG_OPTS = [['ar', 'العربية'], ['en', 'English'], ['fr', 'Français'], ['tr', 'Türkçe'], ['ur', 'اردو'], ['id', 'Indonesia'], ['ms', 'Melayu'], ['fa', 'فارسی'], ['ru', 'Русский'], ['zh', '中文'], ['es', 'Español'], ['de', 'Deutsch'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['sw', 'Kiswahili'], ['fil', 'Filipino']];
const CONF_AR: Record<string, string> = { high: 'مؤكَّد', medium: 'محتمل', border: 'على الحدّ' };
type Tab = 'overview' | 'invites' | 'bank' | 'forms' | 'balance' | 'rating' | 'ledger' | 'growth' | 'exit' | 'witness' | 'hall' | 'syllabus' | 'iqra'; /* اقْرَأْ ق1 */

export default function AdminMiaar({ tab }: { tab: Tab }) {
  const router = useRouter(); const db = useMemo(() => supabase(), []);
  const [ready, setReady] = useState(false); const [rater, setRater] = useState(false); const [isAdmin, setIsAdmin] = useState(false); const [role, setRole] = useState(''); /* م13-ج: أرشفة التأسيسية للمديرين */ /* م4-ج: دور «المصحّح» — غرفة التصحيح فقط */ const [tok, setTok] = useState(''); const [data, setData] = useState<any>(null); const [error, setError] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ program_id: '', /* P100-A4 */ kind: 'group', label_ar: '', lang: 'en', exam_mode: 'adaptive', blueprint_id: '', purpose: '', expires_at: '', max_seats: '', note: '', recipients: '', proctor_mode: '', location: '', org_id: '', send_mail: false, emails: '' }); /* P76: send_mail/emails */
  /* P77 «المكنسة»: تحديد دعوات → بصمة → حذف نهائي بتأكيد؛ + جلسات معلّقة ونتائج يتيمة */
  const [sweep, setSweep] = useState<{ open: boolean; sel: string[]; fp: any[]; sugg: any; with_results: boolean; confirm: string; days: number; result: any; loading: boolean }>({ open: false, sel: [], fp: [], sugg: null, with_results: false, confirm: '', days: 30, result: null, loading: false });
  async function sweepLoad(sel: string[]) { setSweep((x) => ({ ...x, open: true, sel, loading: true, result: null, confirm: '' })); try { const j = await fetch(`/api/admin/miaar?cleanup=1&ids=${encodeURIComponent(sel.join(','))}`, { headers: await H(), cache: 'no-store' }).then((r) => r.json()); setSweep((x) => ({ ...x, fp: j?.footprint || [], sugg: j?.suggestions || null, loading: false })); } catch { setSweep((x) => ({ ...x, loading: false })); } }
  const sweepToggle = (id: string) => { const sel = sweep.sel.includes(id) ? sweep.sel.filter((x) => x !== id) : [...sweep.sel, id]; if (sweep.open) sweepLoad(sel); else setSweep((x) => ({ ...x, sel })); };
  const [funnelFor, setFunnelFor] = useState<string | null>(null); /* P100-A3 */
  const [mailFor, setMailFor] = useState<{ invite: any; mode: 'unsent' | 'unopened' | 'all'; emails: string; result: any } | null>(null); /* P76 «رسول مِعيار» */ /* م8-ب: '' = الافتراضي العام · P68-ج: org_id = الجهة (شعارها على البطاقة) */
  const [bps, setBps] = useState<any[]>([]);  /* م2-ب: المخطّطات النشطة للدعوات */
  const [orgs, setOrgs] = useState<{ id: string; name_ar: string; logo: string | null }[]>([]);
  const [progs, setProgs] = useState<{ id: string; name_ar: string; lang: string; start_date: string | null }[]>([]); /* P100-A4 */  /* P68-ج: الجهات وشعاراتها لبطاقة الدعوة */
  const [svcOpen, setSvcOpen] = useState(false); const [orders, setOrders] = useState<any[]>([]); /* م7 */
  const [created, setCreated] = useState<any>(null); const [qrFor, setQrFor] = useState<any>(null); const [balFor, setBalFor] = useState<{ invite: any; data: any } | null>(null); const [fmFor, setFmFor] = useState<any>(null); /* P68-ب */ const [retake, setRetake] = useState({ email: '', note: '' });
  const fresh = async () => { const { data: s } = await db.auth.getSession(); const tk = s.session?.access_token || tok; if (tk && tk !== tok) setTok(tk); return tk; };
  const H = async (tk?: string) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${tk || await fresh()}` });
  async function load(tk?: string) { const j = await fetch('/api/admin/miaar', { headers: await H(tk), cache: 'no-store' }).then(r => r.json()).catch(() => null); if (!j?.success) { setError(j?.error || 'تعذّر التحميل'); return null; } setData(j); return j; }
  async function post(body: any) { setBusy(body.action + (body.id || body.table || '')); setError(''); setOk(''); try { const res = await fetch('/api/admin/miaar', { method: 'POST', headers: await H(), body: JSON.stringify(body) }); const j: any = await res.json().catch(() => ({ success: false, error: `الخادم لم يردّ بصيغة صحيحة (HTTP ${res.status})` })); /* P76: لا صمت عند مهلة/عطل */ if (!j?.success) { setError(j?.error || 'تعذّر التنفيذ'); return null; } if (j.note_ar) setOk(j.note_ar); return j; } catch (e: any) { setError(`تعذّر الاتصال بالخادم: ${String(e?.message || e)}`); return null; } finally { setBusy(''); } }
  useEffect(() => { (async () => {
    const { data: { user } } = await db.auth.getUser(); if (!user) { router.replace('/login?next=/admin/miaar'); return; }
    const { data: prof } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
    setIsAdmin(['PLATFORM_ADMIN', 'SUPER_ADMIN', 'ADMIN'].includes(String((prof as any)?.role || '').toUpperCase())); setRole(String((prof as any)?.role || '').toUpperCase());
    if (!STAFF.includes(String((prof as any)?.role || '').toUpperCase())) {
      /* م4-ج: من يحمل صلاحية miaar.rate عبر طبقة الأدوار (دور «المصحّح») يدخل غرفة التصحيح وحدها */
      const { data: s0 } = await db.auth.getSession(); const tk0 = s0.session?.access_token || '';
      const j = tk0 ? await fetch('/api/roles', { headers: { Authorization: `Bearer ${tk0}` }, cache: 'no-store' }).then((r) => r.json()).catch(() => null) : null;
      const canRate = Array.isArray(j?.permissions) && (j.permissions.includes('miaar.rate') || j.permissions.includes('*'));
      if (!canRate) { router.replace('/dashboard'); return; }
      if (tab !== 'rating') { router.replace('/admin/miaar/rating'); return; }
      setTok(tk0); setRater(true); setReady(true); return;
    }
    const { data: s } = await db.auth.getSession(); const tk = s.session?.access_token || ''; setTok(tk); await load(tk); setReady(true);
    if (tab === 'invites') { try { const o = await fetch('/api/admin/miaar/service', { headers: await H(tk), cache: 'no-store' }).then((r) => r.json()); setOrders(Array.isArray(o?.orders) ? o.orders : []); } catch { setOrders([]); } /* م7 */
      const j = await fetch('/api/admin/miaar/forms?list=1', { headers: await H(tk), cache: 'no-store' }).then((r) => r.json()).catch(() => null); setBps(((j?.blueprints || []) as any[]).filter((b) => b.status === 'active')); }
    if (tab === 'invites') { void fetch('/api/admin/miaar?programs=1', { headers: await H(tk), cache: 'no-store' }).then((r) => r.json()).then((j) => setProgs(Array.isArray(j?.programs) ? j.programs : [])).catch(() => setProgs([])); /* P100-A4 */ const o = await fetch('/api/admin/miaar?orgs=1', { headers: await H(tk), cache: 'no-store' }).then((r) => r.json()).catch(() => null); setOrgs(Array.isArray(o?.orgs) ? o.orgs : []); }
  })(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createInvite(e: React.FormEvent) { e.preventDefault(); const j = await post({ action: 'invite_create', ...form, program_id: form.program_id || undefined, /* P100-A4 */ org_id: form.org_id || undefined, blueprint_id: form.blueprint_id || undefined, max_seats: form.max_seats ? Number(form.max_seats) : undefined, expires_at: form.expires_at || undefined }); if (j) { setCreated(j); setForm({ ...form, label_ar: '', recipients: '', emails: '' }); await load(); } }
  const copy = (t: string) => { navigator.clipboard?.writeText(t).then(() => setOk('نُسخ')).catch(() => setError('تعذّر النسخ')); };
  const poster = (inv: any) => {
    const url = inv.url || created?.url; const w = window.open('', '_blank', 'width=720,height=960'); if (!w) return;
    const org = orgs.find((o) => o.id === inv.org_id) || null; /* P68-ج: شعار أَثَر + شعار الجهة (إن وُجد) على البطاقة */
    const logos = `<div class="lg"><img src="/icons/icon-192.png" alt="أَثَر"><span>${org ? '<i></i>' : ''}</span>${org?.logo ? `<img src="${org.logo}" alt="">` : ''}</div>${org ? `<p class="og">${org.name_ar}</p>` : ''}`;
    w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مِعيار — ${inv.label_ar}</title><style>.lg{display:flex;justify-content:center;align-items:center;gap:18px;margin-bottom:6px}.lg img{height:64px;max-width:160px;object-fit:contain}.lg i{display:block;width:1px;height:48px;background:#D9CBC2}.og{margin:0 0 4px;font-size:18px;font-weight:800;color:#3A1F36}body{font-family:var(--font-ar),"IBM Plex Sans Arabic",Arial,sans-serif;text-align:center;padding:40px;color:#3A1F36}h1{font-size:44px;color:#22101F;margin:10px 0}h2{font-size:26px;margin:0 0 20px;color:#1F4F4A}p{font-size:18px;line-height:1.8}.u{direction:ltr;font-size:16px;color:#1F4F4A;word-break:break-all}.c{font-size:34px;letter-spacing:.2em;font-weight:900;margin:14px 0}svg{width:300px;height:300px}@media print{button{display:none}}</style></head><body>${logos}<p style="font-size:14px;color:#8E7F8A">بوّابة أَثَر · ${MIAAR_NAMES_AR.official}</p><h1>مِعيار</h1><h2>${MIAAR_NAMES_AR.poster_line}</h2>${qrSvg(url, 300, 'M', '#3A1F36')}<div class="c">${inv.code}</div><p class="u">${url}</p><p>${inv.label_ar}${inv.expires_at ? `<br>حتى ${new Date(inv.expires_at).toLocaleDateString('ar-SA')}` : ''}</p><p style="font-size:14px;color:#8E7F8A">القواعد والمفردات · القراءة · الاستماع — وفق الإطار الأوروبي المرجعي A1–C2 · لا يحتاج حسابًا</p><button onclick="print()">طباعة</button></body></html>`);
    w.document.close();
  };

  if (ready && rater) return (
    <div className="am rm-page"><style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="am-wrap" data-testid="mi-rater-mode">
        <RoomHead title={<>غرفة التصحيح</>} desc={<><p>أنت هنا بصفة «المصحّح»: ترى الأداءات بلا أسماء، وتقرأ قراءتك وحدك، وما تعتمده يظهر في بطاقة المتقدّم على الرمز نفسه. لا بنك ولا سجلّ هنا — عمدًا.</p></>} actions={<><Link href="/me" className="rm-btn"><Icon name="users" size={16} /> صفحتي</Link></>} />
        <Rating auth={() => H()} />
        <section className="am-card" style={{ marginTop: 14 }}><h3>طابور «أُنتج» — اقْرَأْ <small>نصوص كتابة أرسلها متعلّمو اقْرَأْ لقراءة بشرية: سلّم تحليلي من 4 وتعليق وجملة واحدة تعيد كتابتها.</small></h3><IqraQ2Desk auth={() => H()} raterOnly /></section>
      </div>
    </div>
  );
  if (!ready) return <div className="am rm-page"><style dangerouslySetInnerHTML={{ __html: CSS }} /><div className="am-wrap"><div className="am-card">{error ? <span className="am-err">{error}</span> : 'جارٍ التحميل…'}</div></div></div>;
  const invites: any[] = data?.invites || []; const latest: any[] = data?.latest || []; const cov = data?.coverage;
  const openInv = invites.filter((i) => i.status === 'open').length;
  return (
    <div className="am rm-page"><style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="am-wrap">
        <PortalAdminTabs counts={{ '/admin/miaar': openInv }} />
        <RoomHead title={<>{tab === 'iqra' ? 'اقْرَأْ — مكتب المحتوى' : tab === 'syllabus' ? 'خريطة المنهج — وسم وحدات المستوى' : tab === 'hall' ? 'قاعة الشاهد — مركز المراقبة الإلكترونية للاختبارات' : tab === 'witness' ? 'غرفة الشاهد — سجلّ نزاهة الاختبار' : tab === 'exit' ? 'اختبار نهاية المستوى — معياري (CEFR)' : tab === 'overview' ? 'التقارير' : tab === 'bank' ? 'بنك الأسئلة' : tab === 'forms' ? 'منشئ النماذج' : tab === 'balance' ? 'ميزان مِعيار' : tab === 'rating' ? 'غرفة التصحيح' : tab === 'ledger' ? 'سجلّ مِعيار' : tab === 'growth' ? 'النموّ والمقارنة' : MIAAR_NAMES_AR.invites}</>} desc={<><p>{tab === 'iqra' ? 'حلقات التعلّم الذاتي لكلّ مستوى من Pre-A1 إلى C2: تُستورد مسوَّداتٍ وتُعتمد بيدك، ولا يرى المتعلّم إلا ما اعتُمد. التسكين من قرار مِعيار.' : tab === 'syllabus' ? 'وحدات كل مستوى (من واصفات CEFR) تُعتمد بيدك، وتُوسم بها بنود البنك، فيوازن اختبار العبور تغطيتها دون أن يغيّر عددًا أو وزنًا — ويقرأ المتعلّم «وحدات تحتاج مراجعة»، وتقرأ أنت «أين ضعفت المجموعة؟».' : tab === 'hall' ? 'كل من يختبر الآن — في كل الدعوات والاختبار الفردي — على شاشة واحدة: فرديًّا، أو حسب القاعات، أو حسب الأماكن. الأسوأ أولًا، والهمسة بدل الإنذار.' : tab === 'witness' ? 'الفرصة الثانية للمراقبة: شريط اللقطات بالزمن، الأحداث مثبَّتة عليه، لقطة الهوية، ثم «حكم الشاهد» بتوقيعك — لا حكم آلي، ولا تغادر الصور هذه الغرفة.' : tab === 'exit' ? 'لوحة الشعبة: من بدأ ومن أنهى، الحكم المركّب (استقبالي 60% · كتابة 20% · تحدّث 20%)، عدّاد الاجتياز، و«قرار العبور» بتوقيع إنسان. الدعوة تُنشأ من زرّ «اختبار نهاية المستوى» بجانب كل قاعة في إدارة القاعات.' : tab === 'growth' ? 'هل نما المتقدّم؟ وهل أثّر البرنامج؟ رحلةُ كلّ متقدّم على سُلّم واحد بحكمٍ يحترم خطأ القياس، ومجموعةٌ مقابل مجموعة بحجم الأثر، وقبل/بعد البرنامج بالأزواج — و«شهادة النموّ» لا يُصدرها إلا إنسان.' : tab === 'ledger' ? 'دفتر النتائج: أمام كل متقدّم قرارُ تسكينه (المستوى والبرنامج والشعبة) وإجراءاتُه — أرشفة، إعادة، حذف. ما لا يحسمه إنسان في مهلته يُسكَّن على توصية مِعيار، إلا «المنطقة الرمادية» فتبقى لإنسان.' : tab === 'rating' ? 'أداءات الكتابة والتحدّث من «غرفة الأداء»: يقرؤها ويسمعها إنسان على سُلّم تقدير معلن، ويُصدرها إلى بطاقة المتقدّم على الرمز نفسه. الذكاء الاصطناعي يقترح للنصوص بموافقة المتقدّم فقط — ولا يُنشر شيء قبل إنسان.' : tab === 'balance' ? 'المقياس الذي يزن نفسه: تحليل البنود من إجابات حقيقية، شهادة موثوقية لكل مستوى، ومعايرة راش تقترح — وأنت تعتمد. لا اسم ولا بريد في أي رقم.' : tab === 'overview' ? 'تقرير فردي أو جماعي أو مرحلة، أو تقرير عن حالة البنك. النتائج تُكتب في «التسكين» مباشرة، والقرار الأكاديمي بيد إنسان.' : tab === 'forms' ? 'نموذج الاختبار مخطّط: نوعه (تحديد مستوى · شامل · تكيفي · قصير · اجتياز مستوى · خاص) ومستوياته ومصفوفة البنود وطريقة السحب والمدة وحدّ الاجتياز. البنود نفسها تُسحب عشوائيًا في كل جلسة من البنك المعتمد — المسؤول يضبط البنية، لا الأسئلة بعينها إلا إن أراد.' : tab === 'bank' ? 'عمليات البنك: تغطية كل مستوى ومهارة مقابل خطة النموذج، وتحرير البنود والمقاطع واعتماد الدفعات. البند الجديد يبدأ «قيد المراجعة» ولا يصل إلى المتقدّم إلا بعد اعتماد بشري.' : 'دعوة جماعية برمز وQR وملصق، أو شخصية برابط لكل بريد — مع تتبّع مَن فتح ومَن بدأ ومَن أنهى ومستواه.'}</p></>} actions={<>
          <Link href="/admin/placements" className="rm-btn primary"><Icon name="download" size={16} /> تصدير النتائج CSV</Link>
          <Link href="/miaar" className="rm-btn"><Icon name="play" size={16} /> صفحة الاختبار</Link>
        </>} />
        {/* هوية v1.2 (2026-11-23): من 12 لسانًا مرقّمًا إلى ثلاثة مكاتب بحسب من دخل — مكتب المدير · مكتب المؤلّف · مكتب المصحّح والشاهد.
            مكتبك أوّلًا ومفتوح، والمكتبان الآخران مطويان بعنوانهما (تفتحهما بنقرة). الصلاحيات الفعلية تبقى على الخادم لكل قسم كما كانت. */}
        <nav className="mm-desks" aria-label="مكاتب مِعيار">
          {(() => {
            const DESKS = [
              { id: 'manager', label: 'مكتب المدير', who: 'مدير النظام · مدير البرامج · محلّل الجودة', color: '#6A3350', tabs: [['overview', 'التقارير', '/admin/miaar'], ['invites', MIAAR_NAMES_AR.invites, '/admin/miaar/invites'], ['ledger', 'السجلّ', '/admin/miaar/ledger'], ['growth', 'النموّ والمقارنة', '/admin/miaar/growth'], ['exit', 'نهاية المستوى · عُبور', '/admin/miaar/exit'], ['balance', 'الميزان', '/admin/miaar/balance']] },
              { id: 'author', label: 'مكتب المؤلّف', who: 'مؤلّف البنود · محلّل الجودة', color: '#D4614A', tabs: [['bank', 'بنك البنود', '/admin/miaar/bank'], ['forms', 'منشئ النماذج', '/admin/miaar/forms'], ['syllabus', 'خريطة المنهج', '/admin/miaar/syllabus'], ['iqra', 'اقْرَأْ', '/admin/iqra']] },
              { id: 'rater', label: 'مكتب المصحّح والشاهد', who: 'المصحّح · الشاهد · محلّل الجودة', color: '#D9A866', tabs: [['rating', 'التصحيح', '/admin/miaar/rating'], ['hall', 'القاعة', '/admin/miaar/hall'], ['witness', 'غرفة الشاهد', '/admin/miaar/witness']] },
            ] as const;
            const mine = rater ? 'rater' : /AUTHOR|ITEM/.test(role) ? 'author' : 'manager';
            const here = DESKS.find(d => (d.tabs as readonly (readonly string[])[]).some(t => t[0] === tab))?.id || mine;
            const order = [...DESKS].sort((a, b) => (a.id === mine ? -1 : b.id === mine ? 1 : 0));
            return order.map(d => { const open = d.id === here || d.id === mine; return (
              <details key={d.id} className={`mm-desk ${d.id === mine ? 'mine' : ''} ${d.id === here ? 'here' : ''}`} open={open} style={{ ['--d' as string]: d.color } as React.CSSProperties} data-testid={`mm-desk-${d.id}`}>
                <summary><i /><b>{d.label}</b><small>{d.who}</small>{d.id === mine && <em>مكتبك</em>}</summary>
                <div className="mm-desk-links">{d.tabs.map(([k, l, h]) => <Link key={k} href={h} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined}>{l}</Link>)}</div>
              </details>); });
          })()}
        </nav>
        <LiveBadge auth={() => H()} active={tab === 'hall'} />
        {error && <div className="am-err" role="alert">{error}</div>}{ok && <div className="am-ok" role="status">{ok}</div>}
        <div className="mm-cards">
          <div className="mm-card navy"><span>نتائج الاختبارات</span><b>{latest.length}</b><small>آخر التقارير في السجل</small></div>
          <div className="mm-card teal"><span>جلسات مِعيار</span><b>{data?.sessions ?? 0}</b><small>كل الجلسات المسجّلة</small></div>
          <div className="mm-card gold"><span>دعوات مفتوحة</span><b>{openInv}</b><small>رمز أو رابط شخصي ما زال يعمل</small></div>
          <div className="mm-card sand"><span>بنود معتمدة</span><b>{cov?.total_approved ?? 0}</b><small>{cov?.passages ?? 0} نصًّا معتمدًا · تدخل السحب</small></div>
        </div>

        {tab === 'overview' && <>
          <section className="am-card"><h3>آخر النتائج <small>بطاقة المستوى لكل متقدّم — الرمز يفتحها ويتحقّق منها</small></h3>
            {!latest.length ? <div className="am-empty">لا نتائج بعد. أول متقدّم يفتح <Link href="/miaar">/miaar</Link> ويظهر هنا.</div> : <table className="mm-t"><thead><tr><th>المتقدّم</th><th>المستوى</th><th>الالتحاق</th><th>الثقة</th><th>الرمز</th><th>التاريخ</th><th>السجلّ</th></tr></thead><tbody>
              {latest.map((r) => <tr key={r.id}><td>{r.name}<br /><small dir="ltr">{r.email}</small></td><td><b>{r.demonstrated || '—'}</b></td><td>{r.entry || '—'}</td><td className={`mm-c ${r.confidence || ''}`}>{CONF_AR[r.confidence] || '—'}</td><td>{r.code ? <a href={`/miaar/result/${r.code}`} target="_blank" rel="noreferrer" dir="ltr">{r.code}</a> : <small>قديم</small>}</td><td><small>{new Date(r.taken_at).toLocaleString('ar-SA')}</small></td><td><Link className="am-btn small ghost" href={`/admin/miaar/ledger?q=${encodeURIComponent(r.email)}`} data-testid="ov-ledger">القرار والإجراءات</Link></td></tr>)}
            </tbody></table>}
            <p className="mm-note">الأرشفة والحذف وإذن الإعادة وقرار التسكين لكل متقدّم في <Link href="/admin/miaar/ledger">السجلّ (07)</Link>. النتائج كلها تُسجَّل أيضًا في «التسكين» (<Link href="/admin/placements">/admin/placements</Link>) وفي سجل التعلّم لصاحب الحساب إن وُجد.</p>
          </section>
          <section className="am-card"><h3>موافقة إعادة الاختبار <small>مرة واحدة لكل موافقة — تُستهلك مع بداية المحاولة</small></h3>
            <form className="mm-row" onSubmit={async (e) => { e.preventDefault(); const j = await post({ action: 'retake_approve', ...retake }); if (j) setRetake({ email: '', note: '' }); }}>
              <input dir="ltr" type="email" required placeholder="email@example.com" value={retake.email} onChange={(e) => setRetake({ ...retake, email: e.target.value })} aria-label="بريد المتقدّم" />
              <input placeholder="سبب الموافقة (اختياري)" value={retake.note} onChange={(e) => setRetake({ ...retake, note: e.target.value })} aria-label="السبب" />
              <button className="am-btn" disabled={!!busy}>أذِن بالإعادة</button>
            </form>
          </section>
        </>}

        {tab === 'invites' && <>
          {svcOpen && <ServiceInviteModal onClose={() => setSvcOpen(false)} onCreated={() => void load()} />}
          <RulesEditor auth={() => H()} />
          <section className="am-card mm-svc" data-testid="mm-service">
            <div className="mm-svchead"><h3>خدمة الاختبار المعياري للجهات <small>اختبار نهاية المستوى (CEFR) لمجموعة من خارج البرامج — معهد آخر أو أفراد طلبوا الاختبار فقط</small></h3><button type="button" className="am-btn" onClick={() => setSvcOpen(true)} data-testid="mm-svc-new">طلب خدمة جديد + QR</button></div>
            {!orders.length ? <p className="mm-note">لا طلبات خدمة بعد. يمكن أيضًا إنشاؤها من «منشئ النماذج» على بطاقة SYS-EXIT بزرّ «دعوة خارجية + QR».</p> : <table className="mm-t" data-testid="mm-orders"><thead><tr><th>الجهة الطالبة</th><th>المستوى</th><th>المقاعد</th><th>بدأ</th><th>أنهى</th><th>اجتاز</th><th>الحالة</th><th>المراقب</th><th>اللوحة</th></tr></thead><tbody>
              {orders.map((o) => <tr key={o.id} data-testid="mm-order-row"><td><b>{o.client_name}</b>{o.client_contact ? <><br /><small dir="ltr">{o.client_contact}</small></> : null}</td><td>{o.level}</td><td>{o.seats ?? '—'} / <b>{o.seats_used}</b></td><td>{o.started}</td><td>{o.finished}</td><td>{o.passed}</td><td><span className="mm-pill">{o.status_ar}</span>{o.practice_request?.pending && <><br /><Link className="mm-pill warn" href={`/admin/miaar/exit?invite=${o.invite?.id || ''}#xb-practice`} data-testid="mm-practice-req" title={o.practice_request.message ? `رسالتهم: «${o.practice_request.message}»` : undefined}>🏢 طلب مِران معلّق ({o.practice_request.eligible})</Link></>}</td><td>{o.proctor_signed_at ? '✓ ' + (o.proctor_name || '') : '—'}</td><td className="mm-acts">{o.invite?.id && <Link className="am-btn ghost" href={`/admin/miaar/exit?invite=${o.invite.id}`}>اللوحة</Link>}</td></tr>)}
            </tbody></table>}
          </section>
          <section className="am-card"><h3>دعوة جديدة <small>جماعية: رمز واحد وQR وملصق · شخصية: رابط خاص لكل بريد (يُعرض مرة واحدة)</small></h3>
            <form className="mm-form" onSubmit={createInvite}>
              <label>النوع<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="group">جماعية (رمز + QR)</option><option value="personal">شخصية (رابط لكل بريد)</option></select></label>
              <label>اسم الدعوة<input required minLength={3} maxLength={120} placeholder="جامعة أَثَر — دفعة يناير 2027" value={form.label_ar} onChange={(e) => setForm({ ...form, label_ar: e.target.value })} data-testid="mm-label" /></label>
              <label>الجهة (اختياري — شعارها يظهر مع شعار أَثَر على البطاقة)<select value={form.org_id} onChange={(e) => setForm({ ...form, org_id: e.target.value })} data-testid="mm-org"><option value="">بلا جهة</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name_ar}{o.logo ? ' ★' : ''}</option>)}</select></label>
              <label>البرنامج (اختياري — الدعوة ترث لغته وتُحسب في «فحص الإقلاع»)<select value={form.program_id} data-testid="mm-program" onChange={(e) => { const pid = e.target.value; const pl = progs.find((p) => p.id === pid)?.lang; setForm({ ...form, program_id: pid, lang: pid && pl ? pl : form.lang }); }}><option value="">بلا برنامج</option>{progs.map((p) => <option key={p.id} value={p.id}>{p.name_ar}{p.start_date ? ` — ${p.start_date}` : ''} ({p.lang})</option>)}</select></label>
              <label>لغة الواجهة الافتراضية{(() => { const pl = progs.find((p) => p.id === form.program_id)?.lang; return form.program_id && pl && pl !== form.lang ? <small className="mm-closed"> ⚠ تخالف لغة البرنامج ({pl}) — ستُعتمد لغة البرنامج</small> : null; })()}<select value={form.lang} onChange={(e) => setForm({ ...form, lang: e.target.value })}>{LANG_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label>نمط الاختبار<select value={form.exam_mode} onChange={(e) => setForm({ ...form, exam_mode: e.target.value })}><option value="adaptive">تكيّفي (يبدأ من مِسبار ويتوقّف حين يتّضح المستوى)</option><option value="comprehensive">شامل (كل المستويات من A1)</option></select></label>
              <label>نموذج الاختبار (م2-ب)<select value={form.blueprint_id} onChange={(e) => setForm({ ...form, blueprint_id: e.target.value })} data-testid="mm-blueprint"><option value="">الافتراضي حسب النمط أعلاه</option>{bps.map((b) => <option key={b.id} value={b.id}>{b.name_ar} — {b.plan_total} بندًا · {b.duration_minutes} د ({b.code})</option>)}</select></label>
              <label>الغرض<input maxLength={60} placeholder="تسكين · قبول · تشخيص" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} /></label>
              <label>ينتهي في<input type="date" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} /></label>
              <label>حدّ المقاعد<input type="number" min={1} max={5000} placeholder="بلا حدّ" value={form.max_seats} onChange={(e) => setForm({ ...form, max_seats: e.target.value })} /></label>
              <label>المراقبة («شاهِد»)<select value={form.proctor_mode} onChange={(e) => setForm({ ...form, proctor_mode: e.target.value })} data-testid="mm-mode"><option value="">الافتراضي العام (قاعة + شاهِد)</option><option value="camera">قاعة + شاهِد (لقطات كاميرا)</option><option value="room">قاعة بمراقب (بلا كاميرا)</option><option value="remote">عن بُعد (شاهِد + هوية + ملء الشاشة)</option></select></label>
              <label>المكان (يظهر في قاعة الشاهد)<input maxLength={120} placeholder="فرع جدة — قاعة 2" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} data-testid="mm-location" /></label>
              <label>ملاحظة داخلية<input maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
              {form.kind === 'personal' && <label className="mm-full">المستلمون — سطر لكل شخص: الاسم ثم البريد<textarea rows={5} dir="auto" placeholder={'سارة أحمد sara@example.com\nJohn Smith john@example.com'} value={form.recipients} onChange={(e) => setForm({ ...form, recipients: e.target.value })} /></label>}
              <label className="mm-full mm-check"><input type="checkbox" checked={form.send_mail} onChange={(e) => setForm({ ...form, send_mail: e.target.checked })} data-testid="mm-send-mail" /> أرسل الروابط بالبريد فور الإنشاء <small>(P76 «رسول مِعيار» — رسالة بلغة الدعوة من reports@athar-portal.com، وتُسجَّل في سجلّ الرسائل)</small></label>
              {form.send_mail && form.kind === 'group' && <label className="mm-full">قائمة البريد للدعوة الجماعية — بريد في كل سطر (أو مفصولة بفواصل)<textarea rows={4} dir="ltr" placeholder={'sara@example.com\njohn@example.com'} value={form.emails} onChange={(e) => setForm({ ...form, emails: e.target.value })} /></label>}
              <div className="mm-full"><button className="am-btn" disabled={!!busy} data-testid="mm-create">{busy === 'invite_create' ? (form.send_mail ? 'جارٍ الإنشاء والإرسال…' : 'جارٍ الإنشاء…') : (form.send_mail ? 'أنشئ الدعوة وأرسل البريد' : 'أنشئ الدعوة')}</button></div>
            </form>
            {created && <div className="mm-created" data-testid="mm-created">
              <div className="mm-qr" dangerouslySetInnerHTML={{ __html: qrSvg(created.url, 140, 'M', '#3A1F36') }} />
              <div><b>{created.invite.label_ar}</b> · الرمز <code dir="ltr">{created.invite.code}</code><br /><a href={created.url} target="_blank" rel="noreferrer" dir="ltr">{created.url}</a>
                <div className="mm-row"><button type="button" className="am-btn ghost" onClick={() => copy(created.url)}>نسخ الرابط</button><button type="button" className="am-btn ghost" onClick={() => copy(created.share_text)}>نسخ نص الرسالة</button><button type="button" className="am-btn ghost" onClick={() => poster({ ...created.invite, url: created.url })}>ملصق QR للطباعة</button></div>
                {created.mail && <div className={`mm-mail ${created.mail.ok && !created.mail.failed ? 'ok' : 'warn'}`} data-testid="mm-created-mail">✉ {created.mail.ok ? created.mail.note_ar : `تعذّر الإرسال: ${created.mail.error}`}{created.mail.ok && !!created.mail.outcomes?.filter((o: any) => !o.ok).length && <ul>{created.mail.outcomes.filter((o: any) => !o.ok).map((o: any) => <li key={o.email}><span dir="ltr">{o.email}</span> — {o.error}</li>)}</ul>}</div>}
                {!!created.links?.length && <details open><summary>{created.links.length} رابطًا شخصيًّا — انسخها الآن</summary><button type="button" className="am-btn ghost" onClick={() => copy(created.links.map((l: any) => `${l.name || ''} <${l.email}>: ${l.url}`).join('\n'))}>نسخ الكل</button><ul className="mm-links">{created.links.map((l: any) => <li key={l.email}><span>{l.name || '—'} <small dir="ltr">{l.email}</small></span><code dir="ltr">{l.url}</code></li>)}</ul></details>}
              </div></div>}
          </section>
          <section className="am-card"><h3>الدعوات <small>فُتح / بدأ / أنهى — وتوزيع مستويات الالتحاق</small>{isAdmin && <button type="button" className={`am-btn ${sweep.open ? '' : 'ghost'} small mm-sweep-btn`} data-testid="mm-sweep" onClick={() => sweep.open ? setSweep((x) => ({ ...x, open: false })) : sweepLoad(sweep.sel)}>🧹 تنظيف{sweep.sel.length ? ` (${sweep.sel.length})` : ''}</button>}</h3>
            {sweep.open && <div className="mm-created mm-sweep" data-testid="mm-sweep-panel"><div style={{ flex: 1 }}>
              <b>🧹 المكنسة — حذف نهائي بتحكّم بسيط</b> <small>حدّد الدعوات من المربّعات في الجدول، أو بالأزرار السريعة؛ تظهر بصمة كل دعوة قبل الحذف. الحذف لا يُستردّ ويُسجَّل في سجلّ التدقيق.</small>
              {sweep.sugg && <div className="mm-row mm-sweep-quick">
                <button type="button" className="am-btn ghost small" disabled={!sweep.sugg.test?.length} onClick={() => sweepLoad(Array.from(new Set([...sweep.sel, ...sweep.sugg.test])))}>حدّد التجريبية ({sweep.sugg.test?.length || 0})</button>
                <button type="button" className="am-btn ghost small" disabled={!sweep.sugg.stale?.length} onClick={() => sweepLoad(Array.from(new Set([...sweep.sel, ...sweep.sugg.stale])))}>حدّد المغلقة/المنتهية بلا نتائج ({sweep.sugg.stale?.length || 0})</button>
                <button type="button" className="am-btn ghost small" disabled={!sweep.sel.length} onClick={() => sweepLoad([])}>إلغاء التحديد</button>
              </div>}
              {sweep.loading ? <p className="mm-note">جارٍ حساب البصمة…</p> : !!sweep.fp.length && <table className="mm-t mm-sweep-t"><thead><tr><th>الدعوة</th><th>الرمز</th><th>الحالة</th><th>مستلمون</th><th>جلسات</th><th>نتائج</th><th></th></tr></thead><tbody>
                {sweep.fp.map((f: any) => <tr key={f.id} className={f.reports ? 'has-results' : ''}><td><b>{f.label_ar}</b>{f.test && <span className="mm-tag">تجريبية</span>}<br /><small>{new Date(f.created_at).toLocaleDateString('ar-SA')}{f.expires_at ? ` · حتى ${new Date(f.expires_at).toLocaleDateString('ar-SA')}` : ''}</small></td><td><code>{f.code}</code></td><td>{f.status === 'open' ? 'مفتوحة' : 'مغلقة'}</td><td>{f.recipients}</td><td>{f.sessions}{f.active_sessions ? <small> ({f.active_sessions} نشطة)</small> : null}</td><td><b className={f.reports ? 'warn' : ''}>{f.reports}</b></td><td><button type="button" className="am-btn ghost small" onClick={() => sweepToggle(f.id)}>أزل</button></td></tr>)}
              </tbody></table>}
              {!!sweep.fp.length && <>
                {sweep.fp.some((f: any) => f.reports) && <label className="mm-check warn"><input type="checkbox" checked={sweep.with_results} onChange={(e) => setSweep((x) => ({ ...x, with_results: e.target.checked }))} data-testid="mm-sweep-results" /> احذف النتائج المرتبطة أيضًا ({sweep.fp.reduce((a: number, f: any) => a + (f.reports || 0), 0)} نتيجة — تقارير المتقدّمين ورموز ML الخاصة بها تختفي نهائيًّا)</label>}
                <div className="mm-row">
                  {sweep.fp.length > 1 && <input className="mm-confirm" dir="ltr" placeholder={`اكتب ${sweep.fp.length} للتأكيد`} value={sweep.confirm} onChange={(e) => setSweep((x) => ({ ...x, confirm: e.target.value }))} data-testid="mm-sweep-confirm" />}
                  <button type="button" className="am-btn danger" disabled={!!busy || (sweep.fp.length > 1 && sweep.confirm.trim() !== String(sweep.fp.length))} data-testid="mm-sweep-go" onClick={async () => { if (!window.confirm(`حذف ${sweep.fp.length} دعوة نهائيًّا${sweep.with_results ? ' مع نتائجها' : ''}؟`)) return; const j = await post({ action: 'cleanup_purge', ids: sweep.fp.map((f: any) => f.id), with_results: sweep.with_results, confirm: sweep.confirm }); if (j) { setSweep((x) => ({ ...x, result: j, sel: [], fp: [], confirm: '' })); await load(); sweepLoad([]); } }}>{busy === 'cleanup_purge' ? 'جارٍ الحذف…' : `احذف ${sweep.fp.length} دعوة نهائيًّا`}</button>
                </div>
              </>}
              {sweep.result && <div className={`mm-mail ${sweep.result.skipped?.length ? 'warn' : 'ok'}`}>🧹 {sweep.result.note_ar}{!!sweep.result.skipped?.length && <ul>{sweep.result.skipped.map((k: any) => <li key={k.code}><code>{k.code}</code> — {k.reason}</li>)}</ul>}</div>}
              {sweep.sugg && <div className="mm-sweep-extra">
                <div><b>جلسات معلّقة</b> (لم تكتمل، أقدم من <input type="number" min={1} max={365} value={sweep.days} onChange={(e) => setSweep((x) => ({ ...x, days: Number(e.target.value) || 30 }))} className="mm-days" /> يومًا): <b>{sweep.sugg.orphan_sessions}</b> <button type="button" className="am-btn ghost small" disabled={!!busy || !sweep.sugg.orphan_sessions} onClick={async () => { const j = await post({ action: 'cleanup_sessions', days: sweep.days }); if (j) sweepLoad(sweep.sel); }}>امسحها</button> <small>لا تمسّ أي نتيجة — تخفّف الجداول فقط.</small></div>
                <div><b>نتائج بلا دعوة</b> (اختبارات مباشرة قديمة، أقدم من {sweep.days} يومًا): <b>{sweep.sugg.orphan_reports}</b> <button type="button" className="am-btn ghost small" disabled={!!busy || !sweep.sugg.orphan_reports} onClick={async () => { const n = sweep.sugg.orphan_reports; const typed = window.prompt(`حذف ${n} نتيجة بلا دعوة نهائيًّا — اكتب العدد ${n} للتأكيد:`); if (typed === null) return; const j = await post({ action: 'cleanup_orphan_reports', days: sweep.days, confirm: typed }); if (j) { await load(); sweepLoad(sweep.sel); } }}>احذفها</button> <small>تمرّ عبر مسار حذف السجلّ 07 (وسائط · شهود · قرارات · تسكين).</small></div>
              </div>}
            </div></div>}
            {!invites.length ? <div className="am-empty">لا دعوات بعد.</div> : <table className="mm-t"><thead><tr><th>الدعوة</th><th>الرمز</th><th>النمط</th><th>بدأ</th><th>أنهى</th><th>المستويات</th><th>الحالة</th><th></th></tr></thead><tbody>
              {invites.map((i) => <Fragment key={i.id}><tr data-testid="mm-invite-row" className={sweep.sel.includes(i.id) ? 'mm-selected' : ''}><td>{isAdmin && <input type="checkbox" className="mm-pick" checked={sweep.sel.includes(i.id)} onChange={() => sweepToggle(i.id)} title="تحديد للتنظيف" data-testid={`mm-pick-${i.code}`} />}<b>{i.label_ar}</b><br /><small>{i.kind === 'personal' ? `شخصية · ${i.recipients?.length || 0} مستلمًا · بريد ${i.mailed || 0} · فتح ${i.opened || 0} · بدأ ${i.started_known ?? i.started} · أنهى ${i.finished_known ?? i.finished}${i.extras ? ` · +${i.extras} ببريد غير مدرج` : ''}` : `جماعية${i.mail_count ? ` · بريد ${i.mail_count}` : ''}`}{i.expires_at ? ` · حتى ${new Date(i.expires_at).toLocaleDateString('ar-SA')}` : ''}{i.max_seats ? ` · ${i.max_seats} مقعدًا` : ''}</small></td><td><code dir="ltr">{i.code}</code></td><td>{i.exam_mode === 'adaptive' ? 'تكيّفي' : 'شامل'}</td><td>{i.started}</td><td>{i.finished}</td><td>{Object.entries(i.levels || {}).map(([k, v]) => `${k}:${v}`).join(' · ') || '—'}</td><td>{i.status === 'open' ? <span className="mm-open">مفتوحة</span> : <span className="mm-closed">مغلقة</span>}</td>
                <td className="mm-acts"><button type="button" className="am-btn ghost" onClick={() => setQrFor(qrFor?.id === i.id ? null : i)}>QR</button><button type="button" className="am-btn ghost" onClick={() => copy(i.url)}>نسخ</button><button type="button" className={`am-btn ${i.kind === 'personal' && i.recipients?.length && !i.mailed ? '' : 'ghost'}`} data-testid={`mm-mail-${i.code}`} title="إرسال الروابط بالبريد" disabled={i.status !== 'open'} onClick={() => setMailFor(mailFor?.invite?.id === i.id ? null : { invite: i, mode: 'unsent', emails: '', result: null })}>✉ بريد</button><button type="button" className="am-btn ghost" onClick={() => poster(i)}>ملصق</button>{i.kind === 'personal' && <button type="button" className="am-btn ghost" data-testid={`mm-funnel-${i.code}`} title="قمع الدعوة بالبريد (P100-A3)" onClick={() => setFunnelFor(funnelFor === i.id ? null : i.id)}>القمع</button>}{isAdmin && <button type="button" className="am-btn ghost mm-del" title="حذف نهائي (يفتح المكنسة بهذه الدعوة)" data-testid={`mm-del-${i.code}`} onClick={() => sweepLoad([i.id])}>🗑</button>}<button type="button" className="am-btn ghost" data-testid={`mm-bal-${i.code}`} onClick={async () => { if (balFor?.invite?.id === i.id) { setBalFor(null); return; } const r = await fetch(`/api/admin/miaar/balance?invite=${encodeURIComponent(i.id)}`, { headers: await H(), cache: 'no-store' }).then((x) => x.json()).catch(() => null); setBalFor({ invite: i, data: r }); }}>الميزان</button><button type="button" className={`am-btn ${i.form ? '' : 'ghost'}`} data-testid={`mm-form-${i.code}`} title="النموذج المثبَّت" onClick={() => setFmFor(fmFor?.id === i.id ? null : i)}>{i.form ? `${i.form.code} v${i.form.version}${i.form.locked ? ' 🔒' : ''}` : 'النموذج'}</button><button type="button" className="am-btn ghost" disabled={!!busy} onClick={async () => { await post({ action: 'invite_status', id: i.id, status: i.status === 'open' ? 'closed' : 'open' }); await load(); }}>{i.status === 'open' ? 'أغلق' : 'افتح'}</button></td></tr>
                {funnelFor === i.id && <tr className="mm-mail-tr" data-testid="mm-funnel-row"><td colSpan={9}><div className="mm-created" style={{ display: 'block' }}>
                  <b>قمع الدعوة بالبريد — {i.label_ar}</b> <small>فُتح/بدأ/أنهى تُستنتج من الجلسات والتقارير ببريد المستلم؛ التذكير لا يمسح الأثر (P100-A3)</small>
                  <table className="mm-t" style={{ marginTop: 8 }}><thead><tr><th>#</th><th>الاسم</th><th>البريد</th><th>بريد</th><th>فتح</th><th>بدأ</th><th>أنهى</th><th>المستوى</th></tr></thead><tbody>
                    {(i.recipients || []).map((r: any, k: number) => <tr key={r.email} data-testid="mm-funnel-rcp"><td>{k + 1}</td><td>{r.name || '—'}</td><td dir="ltr">{r.email}</td><td>{r.mailed ? `✓${r.mail_count > 1 ? ` ×${r.mail_count}` : ''}` : '—'}{r.mail_error ? ' ⚠' : ''}</td><td>{r.opened ? '✓' : '—'}</td><td>{r.started ? '✓' : '—'}</td><td>{r.finished ? (r.invalid ? <span className="mm-closed">غير صالح</span> : '✓') : '—'}</td><td>{r.level || '—'}</td></tr>)}
                  </tbody></table>
                  {i.extras ? <p className="mm-note">+{i.extras} دخل/دخلوا ببريد غير مدرج في القائمة — انظر «القاعة» للتفاصيل.</p> : null}
                </div></td></tr>}
                {mailFor && mailFor.invite?.id === i.id && <tr className="mm-mail-tr" data-testid="mm-mail-row"><td colSpan={9}><div className="mm-created" data-testid="mm-mail-panel"><div style={{ flex: 1 }}><b>✉ رسول مِعيار — {mailFor.invite.label_ar}</b> <small>لغة الرسالة: {mailFor.invite.lang} · من reports@athar-portal.com · تُسجَّل في /admin/outreach</small>
              {mailFor.invite.kind === 'personal' ? <>
                <div className="mm-row" role="radiogroup">
                  <label className="mm-check"><input type="radio" name="mm-mode" checked={mailFor.mode === 'unsent'} onChange={() => setMailFor({ ...mailFor, mode: 'unsent' })} /> من لم يُرسل له بعد <small>({(mailFor.invite.recipients || []).filter((r: any) => !r.mailed && !r.started && !r.finished).length})</small></label>
                  <label className="mm-check"><input type="radio" name="mm-mode" checked={mailFor.mode === 'unopened'} onChange={() => setMailFor({ ...mailFor, mode: 'unopened' })} /> تذكير لمن لم يفتح <small>({(mailFor.invite.recipients || []).filter((r: any) => !r.opened && !r.started && !r.finished).length}) — رابط جديد يبطل القديم</small></label>
                  <label className="mm-check"><input type="radio" name="mm-mode" checked={mailFor.mode === 'all'} onChange={() => setMailFor({ ...mailFor, mode: 'all' })} /> الجميع عدا من بدأ أو أنهى <small>({(mailFor.invite.recipients || []).filter((r: any) => !r.started && !r.finished).length})</small></label>
                </div>
                <p className="mm-note">كل إرسال يُصدر رمزًا شخصيًّا جديدًا للمستلم ويُبطل روابطه السابقة — فالرسالة الأخيرة في بريده هي الصالحة. من بدأ الاختبار أو أنهاه لا يُراسَل.</p>
              </> : <label className="mm-full">قائمة البريد — بريد في كل سطر (أو مفصولة بفواصل)؛ الرابط العام نفسه للجميع<textarea rows={4} dir="ltr" value={mailFor.emails} onChange={(e) => setMailFor({ ...mailFor, emails: e.target.value })} placeholder={'sara@example.com\njohn@example.com'} /></label>}
              <div className="mm-row"><button type="button" className="am-btn" disabled={!!busy} data-testid="mm-mail-send" onClick={async () => { const j = await post({ action: 'invite_mail', id: mailFor.invite.id, mode: mailFor.mode, emails: mailFor.emails }); if (j) { setMailFor({ ...mailFor, result: j.mail }); await load(); } }}>{busy === 'invite_mail' + mailFor.invite.id ? 'جارٍ الإرسال…' : 'أرسل الآن'}</button><button type="button" className="am-btn ghost" onClick={() => setMailFor(null)}>إغلاق</button></div>
              {mailFor.result && <div className={`mm-mail ${mailFor.result.failed ? 'warn' : 'ok'}`}>✉ {mailFor.result.note_ar}{!!mailFor.result.outcomes?.length && <ul>{mailFor.result.outcomes.map((o: any) => <li key={o.email}><span dir="ltr">{o.email}</span> — {o.ok ? `وصل عبر ${o.channel === 'email' ? 'البريد' : o.channel}` : `تعذّر: ${o.error}`}</li>)}</ul>}</div>}
            </div></div></td></tr>}</Fragment>)}
            </tbody></table>}
            {qrFor && <div className="mm-created"><div className="mm-qr" dangerouslySetInnerHTML={{ __html: qrSvg(qrFor.url, 160, 'M', '#3A1F36') }} /><div><b>{qrFor.label_ar}</b><br /><a href={qrFor.url} dir="ltr" target="_blank" rel="noreferrer">{qrFor.url}</a>{qrFor.recipients?.length ? <ul className="mm-links">{qrFor.recipients.map((r: any) => <li key={r.email}><span>{r.name || '—'} <small dir="ltr">{r.email}</small></span><small>{r.finished ? 'أنهى' : r.started ? 'بدأ' : r.opened ? 'فتح' : r.mailed ? 'أُرسل البريد' : r.mail_error ? `تعذّر البريد: ${r.mail_error}` : 'لم يُرسل'}{r.mail_count > 1 ? ` (×${r.mail_count})` : ''}</small></li>)}</ul> : null}</div></div>}
                        {balFor && <div className="mm-created" data-testid="mm-invite-balance"><div style={{ flex: 1 }}><b>الميزان في الدعوة — {balFor.invite.label_ar}</b>
              {!balFor.data?.report?.ok ? <p className="mm-note">{balFor.data?.report?.reason || balFor.data?.error || 'تعذّر الحساب'}{typeof balFor.data?.report?.sessions === 'number' ? ` (${balFor.data.report.sessions} حتى الآن)` : ''}</p> : (() => { const d = balFor.data.report; return <>
                <p className="mm-note">{d.sessions} جلسة منتهية · {d.responses} إجابة · متوسط الصواب {d.overall_p ?? '—'}% · الزمن الوسيط {d.median_minutes ?? '—'} دقيقة</p>
                <p className="mm-note">توزيع المستويات المثبتة: {Object.entries(d.distribution || {}).map(([k, v]) => `${k}: ${v}`).join(' · ') || '—'}</p>
                {!!d.confusing?.length && <><small>أكثر البنود إرباكًا لهذه المجموعة (قد يكشف ثغرة تدريس لا ثغرة بند):</small><ul className="mm-links">{d.confusing.map((c: any) => <li key={c.item}><span><code dir="ltr">{c.item}</code> {c.level} · صواب {Math.round(c.p * 100)}% من {c.n}</span><small>{c.text}</small></li>)}</ul></>}
              </>; })()}
            </div><button type="button" className="am-btn ghost" onClick={() => setBalFor(null)}>إغلاق</button></div>}
            {fmFor && <FormDesk invite={fmFor} auth={() => H()} onChanged={() => { void load(); }} />}
            <p className="mm-note">البريد وواتساب مؤجَّلان بقرار المالك (ج) — انسخ الرابط أو نص الرسالة أو اطبع الملصق وأرسلها بقناتك.</p>
          </section>
        </>}

        {tab === 'bank' && <section className="am-card"><h3>تغطية البنك مقابل الخطة <small>معتمد / مطلوب لكل خلية — الخلية الحمراء لا تكفي لتوليد نموذج</small></h3>
          {!cov ? <div className="am-empty">تعذّر قراءة البنك — نفّذ ملف SQL أولًا.</div> : <>
            <table className="mm-t mm-cov" data-testid="cov-table"><thead><tr><th>المستوى</th>{SKILLS.map((s) => <th key={s}>{skillLabel(s)}</th>)}<th className="mm-prod">الكتابة <small>صوتك وقلمك</small></th><th className="mm-prod">التحدّث <small>صوتك وقلمك</small></th></tr></thead><tbody>
              {[FLOOR_LEVEL, ...LEVELS].map((lv) => <tr key={lv}><td><b>{BANK_LEVEL_AR[lv as keyof typeof BANK_LEVEL_AR] || lv}</b></td>{SKILLS.map((s) => { const c = cov.cells.find((x: any) => x.level === lv && x.skill === s); const okc = c && c.approved >= c.needed; return <td key={s} className={okc ? 'ok' : 'low'}><b>{c?.approved ?? 0}</b> / {c?.needed ?? 0}{c?.in_review ? <small> · {c.in_review} للمراجعة</small> : null}<br /><small>{Object.entries(c?.by_type || {}).map(([k, v]) => `${k}:${v}`).join(' ') || '—'}</small></td>; })}{['writing', 'speaking'].map((s) => { const c = (cov.productive || []).find((x: any) => x.level === lv && x.skill === s); const okc = c && c.approved >= c.needed; return <td key={s} className={`mm-prod ${okc ? 'ok' : 'low'}`} data-testid={`cov-prod-${lv}-${s}`}><b>{c?.approved ?? 0}</b> / {c?.needed ?? 0}{c?.in_review ? <small> · {c.in_review} للمراجعة</small> : null}</td>; })}</tr>)}
            </tbody></table>
            <div className="am-kpis"><span><b>{cov.total_approved}</b> معتمد من {cov.total_all}</span>{Object.entries(cov.by_status || {}).map(([k, v]) => <span key={k}><b>{v as number}</b> {k}</span>)}<span><b>{cov.descriptors_used}</b> واصفًا مستخدمًا</span></div>
            <p className="mm-note">«ما قبل A1» أرضية مصوّرة تُقدَّم في التكيفي لمن لم يجتز A1. الاختبار يسحب من «معتمد» فقط؛ البنود «للمراجعة» تنتظر قرارك في المحرّر أدناه. عمودا «صوتك وقلمك» (م4-أ): مهام الكتابة والتحدّث — المطلوب 3 معتمدة لكل خلية لتسحب «غرفة الأداء» مهمة عشوائية؛ تعتمدها من تبويب «المهام الإنتاجية» في البنك.</p>
          </>}
        </section>}
        {tab === 'bank' && <BankEditor auth={() => H()} byBatch={cov?.by_batch || {}} isAdmin={isAdmin} role={role} onChanged={() => { void load(); }} />}
        {tab === 'forms' && <FormBuilder auth={() => H()} />}
        {tab === 'balance' && <Balance auth={() => H()} />}
        {tab === 'rating' && <Rating auth={() => H()} />}
        {tab === 'ledger' && <Ledger auth={() => H()} />}
        {tab === 'growth' && <Growth auth={() => H()} />}
        {tab === 'exit' && <ExitBoard auth={() => H()} />}
        {tab === 'witness' && <WitnessRoom auth={() => H()} />}
        {tab === 'hall' && <Hall auth={() => H()} />}
        {tab === 'syllabus' && <SyllabusMap auth={() => H()} />}
        {tab === 'iqra' && <IqraDesk auth={() => H()} />}
        <p className="mm-foot">© 2026 {MIAAR_NAMES_AR.product} — {MIAAR_NAMES_AR.nature}، والقرار الأكاديمي بيد إنسان.</p>
      </div>
    </div>
  );
}
const CSS = `
.am{--navy:#3A1F36;--teal:#D4614A;--teal-deep:#2F6B66;--gold:#D9A866;--gold-line:#F1D9A8;--gold-soft:#FBF4EE;--line:#EADFD6;font-family:var(--font-ar),"IBM Plex Sans Arabic",Arial,sans-serif;direction:rtl;color:#2A1626}
.am :is(button,a,input,select,textarea):focus-visible{outline:3px solid var(--navy);outline-offset:2px}
.am-wrap{max-width:1160px;margin:0 auto;display:grid;gap:14px}
.mm-hbtn{display:inline-flex;align-items:center;gap:8px;min-height:44px;border:1px solid #D9CBC2;background:#fff;color:var(--navy);border-radius:12px;padding:8px 16px;font-size:13.5px;font-weight:800;text-decoration:none;cursor:pointer}.mm-hbtn:hover{background:#F6EBE0;filter:none}.mm-hbtn:active{background:#EADFD6}.mm-hbtn>svg:first-child{width:20px;height:20px;flex:none;border-radius:50%;padding:3px;background:var(--navy);color:#fff;box-sizing:border-box}.mm-hbtn.gold:hover{background:var(--gold-600,#B8893F)}.mm-hbtn.gold:active{background:var(--gold-700,#B8893F)}.mm-hbtn.gold{background:var(--gold);border-color:var(--gold);color:#2A1626}.mm-hbtn.gold:hover{background:#8A5A1E}
.mm-desks{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:start}
.mm-desk{border:1px solid #EADFD6;border-radius:16px;background:#fff;overflow:hidden;border-top:4px solid var(--d)}
.mm-desk.mine{box-shadow:0 14px 34px rgba(42,22,38,.1)}
.mm-desk summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:auto 1fr auto;grid-template-rows:auto auto;column-gap:10px;align-items:center;padding:12px 14px}
.mm-desk summary::-webkit-details-marker{display:none}
.mm-desk summary i{grid-row:1/3;width:12px;height:12px;border-radius:50%;background:var(--d);box-shadow:0 0 0 3px #fff,0 0 0 4px var(--d)}
.mm-desk summary b{font-size:16px;color:#3A1F36}.mm-desk summary small{grid-column:2;color:#8E7F8A;font-size:12px}
.mm-desk summary em{grid-row:1/3;font-style:normal;font-size:11px;font-weight:800;background:#F1D9A8;color:#8A5A1E;border-radius:999px;padding:2px 9px}
.mm-desk-links{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 14px}
.mm-desk-links a{display:inline-flex;align-items:center;border:1px solid #EADFD6;border-radius:999px;padding:6px 12px;font-size:13px;font-weight:700;color:#3A1F36;text-decoration:none;background:#FBF4EE;transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}
.mm-desk-links a:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(42,22,38,.1)}
.mm-desk-links a.on{background:var(--d);color:#fff;border-color:var(--d)}
@media(max-width:1100px){.mm-desks{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){.mm-desk-links a{transition:none}}
.mm-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}.mm-tabs a{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:56px;border:1px solid var(--line);background:#fff;border-radius:999px;padding:8px 22px;font-size:15px;font-weight:900;color:var(--navy);text-decoration:none;box-shadow:0 4px 14px rgba(42,22,38,.04)}
.mm-tabs a i{font-style:normal;font-size:11px;font-weight:900;color:var(--teal);letter-spacing:.14em}.mm-tabs a.on{background:var(--navy);border-color:var(--navy);color:#fff}.mm-tabs a.on i{color:#E2CBDA}
.mm-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
.mm-card{background:#fff;border:1px solid var(--line);border-top:3px solid var(--navy);border-radius:18px;padding:16px 18px;box-shadow:0 6px 18px rgba(42,22,38,.05)}.mm-card span{display:block;font-size:12.5px;font-weight:800;color:#5C4858}.mm-card b{display:block;margin-top:6px;font-size:34px;line-height:1.1;color:var(--navy)}.mm-card small{display:block;margin-top:6px;font-size:11.5px;color:#8E7F8A}
.mm-card.teal{border-top-color:var(--teal)}.mm-card.gold{border-top-color:var(--gold);background:var(--gold-soft)}.mm-card.sand{border-top-color:#B3A5AE}
.am-card{background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px 20px;overflow-x:auto;box-shadow:0 6px 18px rgba(42,22,38,.04)}.am-card h3{margin:0 0 12px;color:var(--navy);font-size:17px;font-weight:900}.am-card h3 small{font-size:12px;color:#8E7F8A;font-weight:600;display:block;margin-top:2px;line-height:1.7}
.am-empty{color:#5C4858;font-size:14px;text-align:center;padding:20px;line-height:1.8}.am-err{color:#9A3A2A;font-size:13px;background:#FBEDE7;border:1px solid #F3C4B6;border-radius:12px;padding:10px 14px;font-weight:700}.am-ok{color:var(--teal-deep);font-size:13px;background:#FBEDE7;border:1px solid #F6D3C8;border-radius:12px;padding:10px 14px;font-weight:700}
.am-kpis{display:flex;gap:16px;flex-wrap:wrap;align-items:center;font-size:13px;color:#5C4858;margin-top:10px}.am-kpis b{font-size:20px;color:var(--navy);margin-inline-end:4px}.am-kpis .g b{color:var(--teal)}
.am-btn{border:1px solid var(--navy);background:var(--navy);color:#fff;border-radius:12px;padding:7px 14px;font:inherit;font-size:13px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-decoration:none;min-height:44px}.am-btn.ghost{background:#fff;color:var(--navy);border-color:var(--line)}.am-btn.ghost:hover{border-color:var(--gold)}.am-btn:disabled{opacity:.5;cursor:default}
.mm-t{width:100%;border-collapse:collapse;font-size:13px}.mm-t th{text-align:start;color:#8E7F8A;font-weight:800;border-bottom:1px solid var(--line);padding:8px;font-size:12px;background:#FBF4EE}.mm-t th:first-child{border-start-end-radius:10px}.mm-t th:last-child{border-start-start-radius:10px}.mm-t td{border-bottom:1px solid #F6EBE0;padding:10px 8px;vertical-align:top}.mm-t small{color:#8E7F8A;font-size:11.5px}.mm-t code{font-size:12px;background:#F6EBE0;border-radius:6px;padding:2px 6px}
.mm-cov td.ok{background:#FBEDE7}.mm-prod{background:#FBF4EE}.mm-prod small{display:block;font-size:10px;color:#8A5A1E;font-weight:600}.mm-cov td.low{background:#FBEDE7}
.mm-c.high{color:var(--teal-deep);font-weight:800}.mm-c.medium{color:#8A5A1E;font-weight:800}.mm-c.border{color:#9A3A2A;font-weight:800}
.mm-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}.mm-row input{font:inherit;border:1px solid var(--line);border-radius:12px;padding:8px 12px;min-height:44px;min-width:200px;background:#fff}.mm-row input:focus{border-color:var(--gold);outline:none}
.mm-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.mm-form label{display:grid;gap:4px;font-size:12.5px;font-weight:800;color:#4A3645}.mm-form input,.mm-form select,.mm-form textarea{font:inherit;border:1px solid var(--line);border-radius:12px;padding:8px 12px;min-height:44px;background:#fff}.mm-form input:focus,.mm-form select:focus,.mm-form textarea:focus{border-color:var(--gold);outline:none}.mm-full{grid-column:1/-1}
.mm-created{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap;background:var(--gold-soft);border:1px solid var(--gold-line);border-radius:14px;padding:14px;margin-top:12px;font-size:13px;line-height:1.8}.mm-created a{color:var(--teal-deep);word-break:break-all}.mm-qr svg{display:block;background:#fff;border-radius:10px;padding:4px}
.mm-check{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#3A1F36}.mm-check small{font-weight:400;color:#6B5B67}.mm-check input{accent-color:#E8795C;width:18px;height:18px;margin:0;flex:none;padding:0}
.mm-sweep-btn{float:left;margin-inline-start:auto}.mm-sweep{border-inline-start:4px solid #B9544A}.mm-sweep-quick{flex-wrap:wrap;margin:8px 0}.mm-sweep-t{margin:8px 0}.mm-sweep-t tr.has-results td{background:#FFF7F3}.mm-sweep-t .warn{color:#B9544A}
.mm-tag{display:inline-block;margin-inline-start:6px;background:#FBEDE7;color:#B9544A;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700}.mm-check.warn{color:#B9544A;margin:8px 0}
.mm-confirm{width:150px;border:1px solid #E5D6CC;border-radius:10px;padding:8px 10px;font:700 14px Tahoma,Arial}.mm-days{width:64px;border:1px solid #E5D6CC;border-radius:8px;padding:3px 6px;margin:0 4px}
.am-btn.danger{background:#B9544A;border-color:#B9544A;color:#fff}.am-btn.danger:disabled{opacity:.45}.mm-pick{width:16px;height:16px;margin-inline-end:8px;vertical-align:middle;accent-color:#B9544A}tr.mm-selected td{background:#FFF7F3}.mm-del{color:#B9544A}
.mm-sweep-extra{margin-top:12px;display:grid;gap:8px;font-size:13px;color:#3A1F36;border-top:1px dashed #E5D6CC;padding-top:10px}
.mm-mail-tr>td{background:#FBF4EE;padding:14px 16px!important;border-inline-start:4px solid #E8795C}
.mm-mail{margin-top:10px;border-radius:12px;padding:10px 14px;font-size:13px;font-weight:700}.mm-mail.ok{background:#E6F3F1;color:#2F6B66}.mm-mail.warn{background:#FBEDE7;color:#B9544A}.mm-mail ul{margin:6px 0 0;padding-inline-start:18px;font-weight:400}
.mm-links{list-style:none;padding:0;margin:6px 0;display:grid;gap:4px;font-size:12px}.mm-links li{display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;border-bottom:1px dashed var(--line);padding:3px 0}.mm-links code{font-size:11px;word-break:break-all}
.mm-open{color:var(--teal-deep);font-weight:800}.mm-closed{color:#8E7F8A;font-weight:800}.mm-acts{display:flex;gap:4px;flex-wrap:wrap}.mm-acts .am-btn{padding:4px 10px;font-size:12px;min-height:36px}
.mm-note{font-size:12.5px;color:#5C4858;line-height:1.7;margin:8px 0 0}.mm-svc{border-color:#D9A866}.mm-svchead{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}.mm-svchead h3{margin:0}.mm-pill{display:inline-block;padding:2px 10px;border-radius:999px;background:#FBF4EE;border:1px solid #D9A866;font-size:12px;font-weight:800;color:#8A5A1E}.mm-pill.warn{background:#F1D9A8;color:#8A5A1E;text-decoration:none;margin-top:4px;font-size:11px}.mm-note code{background:#F6EBE0;border-radius:6px;padding:1px 5px}.mm-log{background:var(--navy);color:#EADFD6;border-radius:12px;padding:12px;font-size:12px;line-height:1.7;white-space:pre-wrap;direction:rtl;text-align:right}
.mm-foot{color:#5C4858;font-size:12.5px;line-height:1.7;margin:4px 0 0;text-align:center}
@media(max-width:1100px){.mm-tabs{grid-template-columns:repeat(2,1fr)}}@media(max-width:760px){.mm-tabs{grid-template-columns:1fr}.mm-hero{padding:22px}.mm-hero h1{font-size:26px}}
`;
