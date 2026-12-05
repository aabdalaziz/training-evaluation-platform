// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * P42-أ «بابٌ واحد لكل دور» — الأدوار بالدعوة.
 *  المبدأ: الأدمن يرسل دعوة للمنسوب (بريد + صفة أو صفات + جهة اختيارية)، والمنسوب يدخل من الباب الواحد /login ويقبلها، فتصبح منحة.
 *  طبقة الأدوار الجديدة (portal_roles / portal_role_grants) تعلو ENUM القديم في profiles.role ولا تهدمه:
 *   · قراءة الأدوار: المنح النشطة + ترجمة القديم تلقائيًا (LEGACY_TO_ROLE).
 *   · الجسر: قبول دور «طاقم» يرفع profiles.role إلى أدنى دور قديم يفتح صفحاته (ترقية فقط) حتى تعمل /admin القديمة فورًا.
 *  المنطق هنا خالص (يُختبر وحده)؛ قاعدة البيانات في الدوال التي تأخذ db.
 */
import { createHash, randomBytes } from 'crypto';

export type Scope = 'platform' | 'org' | 'personal';
export type Role = { code: string; name_ar: string; name_en: string; scope: Scope; landing: string; permissions: string[]; is_staff: boolean; legacy_role: string | null; is_system: boolean; active: boolean; sort: number; term_days?: number | null; cancelled_at?: string | null; cancel_reason?: string | null };
export type Grant = { id: string; user_id: string | null; email: string; role_code: string; org_id: string | null; source: string; expires_at: string | null; revoked_at: string | null; created_at: string; note?: string | null; end_notice_seen_at?: string | null };
export type Invite = { id: string; email: string | null; full_name: string | null; role_codes: string[]; org_id: string | null; message: string | null; expires_at: string; accepted_at: string | null; revoked_at: string | null; created_at: string; kind?: 'personal' | 'group'; max_uses?: number; uses?: number; label?: string | null; grant_expires_at?: string | null };
export const GROUP_MAX_SEATS = 500;

/* ---------- P87: مدد الأدوار وإشعار الانتهاء ---------- */
/** المدة الافتراضية لكل دور جديد (يوم) — تُغيَّر لكل دور من الإدارة (term_days) أو بتاريخ انتهاء لكل شخص */
export const DEFAULT_TERM_DAYS = 365;
/** السقف لأي إسناد (يوم) — ثلاث سنوات */
export const MAX_TERM_DAYS = 1095;
/** الإشعار يُعرض لمدة 60 يومًا بعد الانتهاء ثم يسقط من القائمة */
export const NOTICE_WINDOW_DAYS = 60;
/* ---------- P88: فصل المهام ومنع التداخل ---------- */
/** مهام الأدوار الخمسة = صلاحياتها. كل مهمة لها صاحب واحد فقط. */
export const TASKS_P88: Record<string, string[]> = {
  PARTNERSHIP_COORDINATOR: ['partnerships.pipeline', 'partnerships.agreements', 'partnerships.handoff'],
  RELATIONS_MANAGER: ['relations.contacts', 'relations.feedback', 'relations.room_invites'],
  DIGITAL_MARKETING_MANAGER: ['marketing.calendar', 'marketing.reach', 'marketing.cards'],
  ACCREDITATION_PUBLISHING_MANAGER: ['publishing.approve', 'publishing.release', 'publishing.log'],
  FREE_SPACE_MANAGER: ['freespace.write', 'freespace.translate'],
};
/** الفصل التام: لا يجتمع شخص واحد على أي زوج من الأدوار الخمسة (10 أزواج) */
export const SEPARATION_PAIRS_P88: Array<[string, string]> = Object.keys(TASKS_P88).flatMap((a, i, all) => all.slice(i + 1).map(b => [a, b] as [string, string]));
/** ما يؤول إليه أي دور ملغى: مدير النظام والمالك التقني (قرار المستخدم) */
export const ADMIN_OWNERS = ['ADMIN', 'PLATFORM_ADMIN'] as const;
export const ADMIN_OWNER = 'ADMIN';
/** P88: أساسيات لكل حساب (لا تُسنَد لأي دور، فلا تتشارك) */
export const BASELINE_PERMS = ['me', 'directory.self'] as const;
/** الأدوار الخمسة الجديدة (P87) — نسخة الكود من السجلّ 20271207. بلا صلاحيات بعد: تُمنح في خطوة الصلاحيات */
export const NEW_ROLES_P87: Role[] = [
  { code: 'PARTNERSHIP_COORDINATOR', name_ar: 'منسق الشراكات', name_en: 'Partnerships coordinator', scope: 'platform', landing: '/me', permissions: TASKS_P88.PARTNERSHIP_COORDINATOR, is_staff: false, legacy_role: null, is_system: false, active: true, sort: 100, term_days: DEFAULT_TERM_DAYS },
  { code: 'RELATIONS_MANAGER', name_ar: 'مدير العلاقات', name_en: 'Relations manager', scope: 'platform', landing: '/me', permissions: TASKS_P88.RELATIONS_MANAGER, is_staff: false, legacy_role: null, is_system: false, active: true, sort: 101, term_days: DEFAULT_TERM_DAYS },
  { code: 'DIGITAL_MARKETING_MANAGER', name_ar: 'مدير التسويق الإلكتروني', name_en: 'E-marketing manager', scope: 'platform', landing: '/me', permissions: TASKS_P88.DIGITAL_MARKETING_MANAGER, is_staff: false, legacy_role: null, is_system: false, active: true, sort: 102, term_days: DEFAULT_TERM_DAYS },
  { code: 'ACCREDITATION_PUBLISHING_MANAGER', name_ar: 'مدير الاعتماد والنشر', name_en: 'Accreditation & publishing manager', scope: 'platform', landing: '/me', permissions: TASKS_P88.ACCREDITATION_PUBLISHING_MANAGER, is_staff: false, legacy_role: null, is_system: false, active: true, sort: 103, term_days: DEFAULT_TERM_DAYS },
  { code: 'FREE_SPACE_MANAGER', name_ar: 'مدير المساحة الحرة', name_en: 'Free space manager', scope: 'platform', landing: '/me', permissions: TASKS_P88.FREE_SPACE_MANAGER, is_staff: false, legacy_role: null, is_system: false, active: true, sort: 104, term_days: DEFAULT_TERM_DAYS },
];
const DAY = 86400000;
/** أصغر مدة بين الأدوار التي لها مدة (null إن لم يكن لأيّ منها مدة) */
export const minTerm = (codes: string[], catalog: Role[]): number | null => {
  const t = codes.map(c => catalog.find(r => r.code === c)?.term_days || 0).filter(n => n > 0);
  return t.length ? Math.min(...t) : null;
};
/** يحسب تاريخ انتهاء الدور: تاريخ صريح (YYYY-MM-DD = آخر يوم فيه بتوقيت الرياض) أو المدة الافتراضية أو لا انتهاء */
export function resolveGrantEnd(input: { requested?: string | null; term_days?: number | null; now?: Date }): { ok: true; expires_at: string | null } | { ok: false; error: string } {
  const now = (input.now || new Date()).getTime();
  const raw = String(input.requested ?? '').trim();
  if (raw) {
    const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T23:59:59+03:00` : raw);
    if (!Number.isFinite(t)) return { ok: false, error: 'تاريخ انتهاء الدور غير صالح' };
    if (t <= now) return { ok: false, error: 'تاريخ انتهاء الدور يجب أن يكون في المستقبل' };
    if (t > now + MAX_TERM_DAYS * DAY) return { ok: false, error: `أقصى مدة للدور ${MAX_TERM_DAYS} يومًا` };
    return { ok: true, expires_at: new Date(t).toISOString() };
  }
  if (input.term_days && input.term_days > 0) return { ok: true, expires_at: new Date(now + Math.min(input.term_days, MAX_TERM_DAYS) * DAY).toISOString() };
  return { ok: true, expires_at: null };
}

export type EndedRow = { id: string; role_code: string; revoked_at?: string | null; expires_at?: string | null; end_notice_seen_at?: string | null };
export type EndedNotice = { ids: string[]; role_code: string; reason: 'expired' | 'revoked'; ended_at: string };
/** إشعارات الانتهاء: منحة انتهت (بالتاريخ) أو سُحبت، لم يُعرض إشعارها بعد، ولا يملك الشخص الدور الآن. اعتذار واحد لكل دور. */
export function endedNotices(rows: EndedRow[], heldRoles: string[], nowIso: string, windowDays = NOTICE_WINDOW_DAYS): EndedNotice[] {
  const now = Date.parse(nowIso); const cutoff = now - windowDays * DAY; const by = new Map<string, EndedNotice>();
  for (const g of rows) {
    if (g.end_notice_seen_at || heldRoles.includes(g.role_code)) continue;
    const rev = g.revoked_at ? Date.parse(g.revoked_at) : NaN; const exp = g.expires_at ? Date.parse(g.expires_at) : NaN;
    let reason: 'expired' | 'revoked' | null = null; let at = NaN;
    if (!Number.isNaN(rev) && rev <= now) { reason = 'revoked'; at = rev; }
    else if (!Number.isNaN(exp) && exp <= now) { reason = 'expired'; at = exp; }
    if (!reason || at < cutoff) continue;
    const cur = by.get(g.role_code);
    if (!cur) by.set(g.role_code, { ids: [g.id], role_code: g.role_code, reason, ended_at: new Date(at).toISOString() });
    else { cur.ids.push(g.id); if (at > Date.parse(cur.ended_at)) { cur.reason = reason; cur.ended_at = new Date(at).toISOString(); } }
  }
  return [...by.values()];
}
/** نص الاعتذار: عربي أولًا ثم إنجليزي. التاريخ يُمرَّر منسّقًا من الواجهة. */
export function endNoticeText(p: { name_ar: string; name_en: string; reason: 'expired' | 'revoked'; date_ar: string; date_en: string }) {
  const exp = p.reason === 'expired';
  return {
    title_ar: exp ? 'شكرًا لخدمتك — انتهت مدة دورك' : 'نعتذر — انتهى دورك في البوّابة',
    body_ar: exp
      ? `انتهت مدة دور «${p.name_ar}» بتاريخ ${p.date_ar}، فلم تعد صلاحياته مفعّلة في البوّابة. نشكرك على ما قدّمته بهذه الصفة، ونعتذر عن أي انقطاع أو إزعاج. إن رأيت أن في الأمر خطأً فتواصل مع مدير النظام.`
      : `أُنهي دور «${p.name_ar}» بتاريخ ${p.date_ar}، فلم تعد صلاحياته مفعّلة في البوّابة. نعتذر عن الإزعاج، ونشكرك على وقتك وجهدك. إن رأيت أن في الأمر خطأً فتواصل مع مدير النظام.`,
    title_en: exp ? 'Thank you — your term has ended' : 'We apologise — your role has ended',
    body_en: exp
      ? `Your term as ${p.name_en} ended on ${p.date_en}, so its permissions are no longer active on the portal. Thank you for your service in this role, and we apologise for any disruption. If you believe this is an error, please contact the system administrator.`
      : `The ${p.name_en} role was ended on ${p.date_en}, so its permissions are no longer active on the portal. We apologise for the inconvenience and thank you for your work. If you believe this is an error, please contact the system administrator.`,
  };
}

/** الأدوار النظامية — نسخة الكود من سجلّ SQL (للعرض قبل تحميل القاعدة ولمنطق الاختبارات) */
export const SYSTEM_ROLES: Role[] = [
  { code: 'ADMIN', name_ar: 'مدير النظام', name_en: 'System administrator', scope: 'platform', landing: '/dashboard', permissions: ['*'], is_staff: true, legacy_role: 'ADMIN', is_system: true, active: true, sort: 10 },
  { code: 'LEADERSHIP', name_ar: 'القيادة', name_en: 'Leadership', scope: 'platform', landing: '/hub/leadership', permissions: ['reports.read', 'impact.read', 'finance.read'], is_staff: true, legacy_role: 'QUALITY_ANALYST', is_system: true, active: true, sort: 20 },
  { code: 'EXEC_PROGRAMS', name_ar: 'المشرف التنفيذي للبرامج', name_en: 'Executive supervisor — programs', scope: 'platform', landing: '/hub/programs', permissions: ['programs.write', 'sessions.write'], is_staff: true, legacy_role: 'PROGRAM_MANAGER', is_system: true, active: true, sort: 30 },
  { code: 'EXEC_DIPLOMAS', name_ar: 'المشرف التنفيذي للدبلومات', name_en: 'Executive supervisor — diplomas', scope: 'platform', landing: '/hub/diplomas', permissions: ['diplomas.programs.write', 'credentials.write'], is_staff: true, legacy_role: 'PROGRAM_MANAGER', is_system: true, active: true, sort: 31 },
  { code: 'EXEC_ARABIC', name_ar: 'المشرف التنفيذي لتعليم العربية', name_en: 'Executive supervisor — Arabic', scope: 'platform', landing: '/hub/programs', permissions: ['arabic.programs.write', 'miaar.write'], is_staff: true, legacy_role: 'PROGRAM_MANAGER', is_system: true, active: true, sort: 32 },
  { code: 'QUALITY_MANAGER', name_ar: 'مدير الجودة', name_en: 'Quality manager', scope: 'platform', landing: '/hub/quality', permissions: ['observatory.read', 'evidence.write', 'inclusion.write', 'loop.write'], is_staff: true, legacy_role: 'QUALITY_ANALYST', is_system: true, active: true, sort: 40 },
  { code: 'TEST_AUTHOR', name_ar: 'معدّ الاختبارات', name_en: 'Assessment author', scope: 'platform', landing: '/admin/miaar/bank', permissions: ['miaar.bank.write', 'miaar.forms.write'], is_staff: true, legacy_role: 'QUALITY_ANALYST', is_system: true, active: true, sort: 45 },
  { code: 'RATER', name_ar: 'المصحّح', name_en: 'Rater', scope: 'platform', landing: '/admin/miaar/rating', permissions: ['miaar.rate'], is_staff: true, legacy_role: null, is_system: true, active: true, sort: 56 }, /* م4-ج: غرفة التصحيح فقط — لا جسر إلى ENUM القديم */
  { code: 'ADMIN_SUPERVISOR', name_ar: 'المشرف الإداري', name_en: 'Administrative supervisor', scope: 'platform', landing: '/hub/operations', permissions: ['enrollments.write', 'placements.write', 'invites.write', 'inbox.write'], is_staff: true, legacy_role: 'PROGRAM_MANAGER', is_system: true, active: true, sort: 50 },
  { code: 'FINANCE_MANAGER', name_ar: 'المدير المالي', name_en: 'Finance manager', scope: 'platform', landing: '/hub/finance', permissions: ['payments.write', 'invoices.write', 'contracts.read'], is_staff: true, legacy_role: 'PROGRAM_MANAGER', is_system: true, active: true, sort: 60 },
  { code: 'CONSULTANT', name_ar: 'المستشار', name_en: 'Consultant', scope: 'platform', landing: '/hub/expert', permissions: ['consulting.write'], is_staff: false, legacy_role: null, is_system: true, active: true, sort: 70 },
  { code: 'EXPERT', name_ar: 'الخبير', name_en: 'Expert', scope: 'platform', landing: '/hub/expert', permissions: ['councils.chair', 'onair.answer'], is_staff: false, legacy_role: null, is_system: true, active: true, sort: 71 },
  { code: 'TRAINER', name_ar: 'المدرّب', name_en: 'Trainer', scope: 'platform', landing: '/hub/trainer', permissions: ['sessions.host', 'rooms.host', 'attendance.write'], is_staff: true, legacy_role: 'TRAINER', is_system: true, active: true, sort: 72 },
  { code: 'ORG_ADMIN', name_ar: 'مسؤول المؤسسة', name_en: 'Organization administrator', scope: 'org', landing: '/org', permissions: ['org.members', 'org.reports', 'org.invites'], is_staff: false, legacy_role: null, is_system: true, active: true, sort: 80 },
  { code: 'PARTICIPANT', name_ar: 'المشارك', name_en: 'Participant', scope: 'personal', landing: '/me', permissions: [], is_staff: false, legacy_role: null, is_system: true, active: true, sort: 90 },
  { code: 'TRAINEE', name_ar: 'المشارك', name_en: 'Trainee', scope: 'personal', landing: '/me', permissions: [], is_staff: false, legacy_role: null, is_system: true, active: true, sort: 91 },
  { code: 'STUDENT', name_ar: 'الطالب', name_en: 'Student', scope: 'personal', landing: '/me', permissions: ['miaar'], is_staff: false, legacy_role: null, is_system: true, active: true, sort: 92 },
];
export const ROLE_BY_CODE: Record<string, Role> = Object.fromEntries(SYSTEM_ROLES.map(r => [r.code, r]));
export const LEGACY_TO_ROLE: Record<string, string> = { PLATFORM_ADMIN: 'ADMIN', SUPER_ADMIN: 'ADMIN', ADMIN: 'ADMIN', PROGRAM_MANAGER: 'EXEC_PROGRAMS', QUALITY_ANALYST: 'QUALITY_MANAGER', TRAINER: 'TRAINER' };
/** ترتيب القوة في ENUM القديم — الجسر يرقّي ولا يخفّض */
export const LEGACY_RANK: Record<string, number> = { TRAINEE: 0, STUDENT: 0, LEARNER: 0, TRAINER: 1, QUALITY_ANALYST: 2, PROGRAM_MANAGER: 3, ADMIN: 4, SUPER_ADMIN: 5, PLATFORM_ADMIN: 6 };
export const INVITE_DAYS = 14;
export const MAX_ROLES_PER_INVITE = 5;

export const roleCodeOk = (c: string) => /^[A-Z][A-Z0-9_]{1,39}$/.test(c);
export const normEmail = (e: string) => String(e || '').trim().toLowerCase();
export const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 160;

/** يُنتج رمز دعوة (يُرسل) وبصمته (تُحفظ) — الرمز لا يُخزَّن أبدًا */
export function newInviteToken(): { token: string; hash: string } { const token = randomBytes(24).toString('base64url'); return { token, hash: hashToken(token) }; }
export const hashToken = (token: string) => createHash('sha256').update(String(token || '')).digest('hex');
export const inviteUrl = (site: string, token: string) => `${site.replace(/\/+$/, '')}/join/${token}`;

/** حالة الدعوة للعرض */
export type InviteState = 'pending' | 'accepted' | 'expired' | 'revoked';
export function inviteState(i: Pick<Invite, 'accepted_at' | 'revoked_at' | 'expires_at'> & { kind?: string; max_uses?: number; uses?: number }, nowIso: string): InviteState {
  if (i.revoked_at) return 'revoked';
  if (i.kind === 'group') { if (i.expires_at <= nowIso) return 'expired'; return (i.uses || 0) >= (i.max_uses || 1) ? 'accepted' : 'pending'; }
  if (i.accepted_at) return 'accepted'; if (i.expires_at <= nowIso) return 'expired'; return 'pending';
}
/** المقاعد المتبقية في دعوة جماعية */
export const seatsLeft = (i: { max_uses?: number; uses?: number }) => Math.max(0, (i.max_uses || 1) - (i.uses || 0));
export const INVITE_STATE_AR: Record<InviteState, string> = { pending: 'بانتظار القبول', accepted: 'مقبولة', expired: 'منتهية', revoked: 'ملغاة' };
export const GROUP_STATE_AR: Record<InviteState, string> = { pending: 'مفتوحة', accepted: 'اكتملت المقاعد', expired: 'منتهية', revoked: 'ملغاة' };

/** المنح النشطة فقط */
export const activeGrants = (grants: Grant[], nowIso: string) => grants.filter(g => !g.revoked_at && (!g.expires_at || g.expires_at > nowIso));

/** أدوار المستخدم من المنح + القديم + عضوية مؤسسة */
export function rolesOf(p: { grants: Grant[]; legacyRole?: string | null; orgAdmin?: boolean; nowIso: string; catalog?: Role[] }): string[] {
  const cat = new Map((p.catalog || SYSTEM_ROLES).filter(r => r.active).map(r => [r.code, r] as const));
  const set = new Set<string>();
  for (const g of activeGrants(p.grants, p.nowIso)) if (cat.has(g.role_code)) set.add(g.role_code);
  /* الجسر القديم: مستوى المدير يُحتسب دائمًا؛ وغيره فقط لمن لا منحة طاقم له (المنح هي المرجع متى وُجدت — حتى لا ينعكس جسر ENUM صفةً وهمية) */
  /* P42-ب: منحة شخصية (مدرّب/خبير من هيئة أَثَر، مشارك من دعوة جماعية) لا تُنزِل موظفًا قائمًا — الجسر يسقط فقط أمام منحة طاقم */
  const staffGrant = [...set].some(c => cat.get(c)?.is_staff && c !== 'TRAINER');
  const L = LEGACY_TO_ROLE[String(p.legacyRole || '').toUpperCase()]; if (L && (L === 'ADMIN' || !staffGrant)) set.add(L);
  if (p.orgAdmin) set.add('ORG_ADMIN');
  if (!set.size) set.add('PARTICIPANT');   // كل داخل مشارك على الأقل
  return [...set].sort((a, b) => (cat.get(a)?.sort ?? 999) - (cat.get(b)?.sort ?? 999));
}
export const isStaffRoles = (codes: string[], catalog: Role[] = SYSTEM_ROLES) => codes.some(c => catalog.find(r => r.code === c)?.is_staff && c !== 'TRAINER');
export const isAdminRoles = (codes: string[]) => codes.includes('ADMIN');
export function hasPermission(codes: string[], perm: string, catalog: Role[] = SYSTEM_ROLES): boolean {
  if ((BASELINE_PERMS as readonly string[]).includes(perm)) return true; /* P88: أساسي لكل حساب */
  for (const c of codes) { const r = catalog.find(x => x.code === c); if (!r) continue; if (r.permissions.includes('*') || r.permissions.includes(perm)) return true; const [ns] = perm.split('.'); if (r.permissions.includes(`${ns}.*`)) return true; }
  return false;
}
/** الوجهة بعد الدخول: مدير النظام → /dashboard؛ دور واحد → بابه؛ أدوار عدّة → /hub للاختيار؛ لا أدوار → /me */
export function landingFor(codes: string[], catalog: Role[] = SYSTEM_ROLES, preferred?: string | null): string {
  const cat = new Map(catalog.map(r => [r.code, r] as const));
  if (preferred && codes.includes(preferred) && cat.get(preferred)) return cat.get(preferred)!.landing;
  if (codes.includes('ADMIN')) return cat.get('ADMIN')?.landing || '/dashboard';   // مدير النظام: لوحته هي الباب الأم (كل الأبواب داخلها)
  const distinct = [...new Set(codes.map(c => cat.get(c)?.landing).filter(Boolean))] as string[];
  if (distinct.length === 1) return distinct[0]; if (distinct.length === 0) return '/me'; return '/hub';
}
/** أعلى دور قديم تتطلبه هذه الأدوار (للجسر) — null إن لم تتطلب شيئًا */
export function legacyNeededFor(codes: string[], catalog: Role[] = SYSTEM_ROLES): string | null {
  let best: string | null = null;
  for (const c of codes) { const l = catalog.find(r => r.code === c)?.legacy_role || null; if (l && (best == null || (LEGACY_RANK[l] ?? 0) > (LEGACY_RANK[best] ?? 0))) best = l; }
  return best;
}
export const shouldUpgradeLegacy = (current: string | null | undefined, needed: string | null) => !!needed && (LEGACY_RANK[needed] ?? 0) > (LEGACY_RANK[String(current || '').toUpperCase()] ?? 0);

/** تحقق مدخلات الدعوة */
export function validateInvite(body: any, catalog: Role[], pairs: Array<[string, string]> = SEPARATION_PAIRS_P88): { ok: true; email: string; roles: string[]; full_name: string | null; message: string | null; org_id: string | null; kind: 'personal' | 'group'; max_uses: number; label: string | null; grant_expires_at: string | null } | { ok: false; error: string } {
  const kind: 'personal' | 'group' = body?.kind === 'group' ? 'group' : 'personal';
  const email = kind === 'group' ? '' : normEmail(body?.email); if (kind === 'personal' && !emailOk(email)) return { ok: false, error: 'بريد غير صالح' };
  const max_uses = kind === 'group' ? Math.floor(Number(body?.max_uses)) : 1; if (kind === 'group' && !(max_uses >= 2 && max_uses <= GROUP_MAX_SEATS)) return { ok: false, error: `عدد المقاعد بين 2 و${GROUP_MAX_SEATS}` };
  const label = kind === 'group' ? String(body?.label || '').trim().slice(0, 80) : null; if (kind === 'group' && (label || '').length < 2) return { ok: false, error: 'اكتب اسم الشعبة (مثل: ورشة مدرّبي الرياض — نوفمبر)' };
  const roles = [...new Set((Array.isArray(body?.roles) ? body.roles : [body?.role]).map((x: any) => String(x || '').toUpperCase()).filter(Boolean))] as string[];
  if (!roles.length) return { ok: false, error: 'اختر صفة واحدة على الأقل' }; if (roles.length > MAX_ROLES_PER_INVITE) return { ok: false, error: `حتى ${MAX_ROLES_PER_INVITE} صفات في الدعوة الواحدة` };
  const bad = roles.filter(r => !catalog.some(c => c.code === r && c.active)); if (bad.length) return { ok: false, error: `صفة غير معروفة: ${bad.join(', ')}` };
  const org_id = body?.org_id ? String(body.org_id) : null; if (org_id && !/^[0-9a-f-]{36}$/i.test(org_id)) return { ok: false, error: 'معرّف جهة غير صالح' };
  if (roles.includes('ORG_ADMIN') && !org_id) return { ok: false, error: 'صفة «مسؤول المؤسسة» تحتاج اختيار الجهة' };
  if (kind === 'group' && roles.includes('ADMIN')) return { ok: false, error: 'صفة مدير النظام لا تُمنح بدعوة جماعية' };
  const sep = separationViolations(roles, pairs); if (sep.length) return { ok: false, error: sepMessage(sep[0][0], sep[0][1], catalog) };
  const term = resolveGrantEnd({ requested: body?.expires_at, term_days: minTerm(roles, catalog) }); if (!term.ok) return { ok: false, error: term.error };
  return { ok: true, email, roles, full_name: body?.full_name ? String(body.full_name).trim().slice(0, 120) : null, message: body?.message ? String(body.message).trim().slice(0, 600) : null, org_id, kind, max_uses, label, grant_expires_at: term.expires_at };
}
/** تحقق دور مخصّص جديد */
export function validateRole(body: any): { ok: true; role: Omit<Role, 'is_system' | 'active' | 'sort'> } | { ok: false; error: string } {
  const code = String(body?.code || '').toUpperCase().trim().replace(/[\s-]+/g, '_'); if (!roleCodeOk(code)) return { ok: false, error: 'الرمز: حروف لاتينية كبيرة وأرقام وشرطة سفلية (مثل EXEC_QUALITY)' };
  if (ROLE_BY_CODE[code]) return { ok: false, error: 'هذا رمز دور نظامي' };
  const name_ar = String(body?.name_ar || '').trim().slice(0, 80), name_en = String(body?.name_en || '').trim().slice(0, 80); if (name_ar.length < 2) return { ok: false, error: 'الاسم الرسمي بالعربية مطلوب' };
  const scope = (['platform', 'org', 'personal'] as Scope[]).includes(body?.scope) ? body.scope as Scope : 'platform';
  const landing = /^\/[a-z0-9/_-]*$/i.test(String(body?.landing || '')) ? String(body.landing) : '/hub';
  const permissions = [...new Set((Array.isArray(body?.permissions) ? body.permissions : String(body?.permissions || '').split(/[,\s]+/)).map((p: any) => String(p || '').trim().toLowerCase()).filter((p: string) => /^[a-z_]+(\.[a-z_*]+)?$/.test(p)))] as string[];
  const is_staff = !!body?.is_staff; const legacy_role = is_staff ? (['TRAINER', 'QUALITY_ANALYST', 'PROGRAM_MANAGER', 'ADMIN'].includes(String(body?.legacy_role || '')) ? String(body.legacy_role) : 'QUALITY_ANALYST') : null;
  const td = body?.term_days == null || body.term_days === '' ? null : Math.floor(Number(body.term_days)); if (td !== null && !(td >= 1 && td <= MAX_TERM_DAYS)) return { ok: false, error: `مدة الدور بين 1 و${MAX_TERM_DAYS} يومًا` };
  return { ok: true, role: { code, name_ar, name_en: name_en || code, scope, landing, permissions, is_staff, legacy_role, term_days: td } };
}

/* ---------- قاعدة البيانات (بصلاحية الخدمة) ---------- */
const safe = async <T,>(p: PromiseLike<{ data: T | null; error?: unknown }>, fb: T): Promise<T> => { try { const { data, error } = await p; return error || data == null ? fb : data; } catch { return fb; } };
export const loadCatalog = async (db: any): Promise<Role[]> => { const rows = await safe<Role[]>(db.from('portal_roles').select('*').order('sort'), []); return rows.length ? rows : SYSTEM_ROLES; };

/** أدوار شخص: يربط منح البريد بحسابه عند أول دخول، ثم يقرأ الكل */
export async function myRoles(db: any, user: { id: string; email: string }, catalog?: Role[]): Promise<{ roles: string[]; grants: Grant[]; legacyRole: string | null; landing: string }> {
  const cat = catalog || await loadCatalog(db); const now = new Date().toISOString(); const email = normEmail(user.email);
  if (email) await safe(db.from('portal_role_grants').update({ user_id: user.id }).is('user_id', null).ilike('email', email).select('id'), []);
  const [grants, prof, member] = await Promise.all([
    safe<Grant[]>(db.from('portal_role_grants').select('*').or(`user_id.eq.${user.id},email.ilike.${email || 'x@x'}`).is('revoked_at', null).limit(100), []),
    safe<any>(db.from('profiles').select('role').eq('id', user.id).maybeSingle(), null),
    safe<any[]>(db.from('portal_org_members').select('role').eq('user_id', user.id).eq('role', 'org_admin').limit(1), []),
  ]);
  const roles = rolesOf({ grants, legacyRole: prof?.role || null, orgAdmin: member.length > 0, nowIso: now, catalog: cat });
  return { roles, grants: activeGrants(grants, now), legacyRole: prof?.role || null, landing: landingFor(roles, cat) };
}

/** قبول دعوة: تحقق البصمة والبريد والصلاحية → منح + جسر ENUM + ختم الدعوة */
export async function acceptInvite(db: any, token: string, user: { id: string; email: string; full_name?: string | null }, catalog?: Role[]): Promise<{ ok: true; roles: string[]; landing: string } | { ok: false; error: string; code: string }> {
  const cat = catalog || await loadCatalog(db); const now = new Date().toISOString();
  const inv = await safe<any>(db.from('portal_role_invites').select('*').eq('token_hash', hashToken(token)).maybeSingle(), null);
  if (!inv) return { ok: false, error: 'الدعوة غير موجودة', code: 'not_found' };
  const st = inviteState(inv, now); if (st !== 'pending') return { ok: false, error: st === 'accepted' ? 'هذه الدعوة قُبلت من قبل' : st === 'expired' ? 'انتهت صلاحية الدعوة — اطلب دعوة جديدة' : 'أُلغيت هذه الدعوة', code: st };
  const roles: string[] = (inv.role_codes || []).filter((c: string) => cat.some(r => r.code === c && r.active));
  if (inv.grant_expires_at && Date.parse(inv.grant_expires_at) <= Date.parse(now)) return { ok: false, error: 'مدّة هذا الدور انتهت قبل القبول — اطلب دعوة بمدة جديدة', code: 'term_ended' };
  /* P88: فصل المهام — لا يُقبل دور يتعارض مع ما يحمله الشخص الآن */
  const pairs = await loadConflicts(db); const held = await heldCodesOf(db, inv.kind === 'group' ? user.email : (inv.email || ''), now);
  const clash = separationViolations([...new Set([...held, ...roles])], pairs).filter(([a, b]) => roles.includes(a) || roles.includes(b));
  if (clash.length) return { ok: false, error: sepMessage(clash[0][0], clash[0][1], cat), code: 'role_conflict' };
  if (inv.kind === 'group') {
    /* دعوة جماعية: أي داخل يأخذ مقعدًا مرة واحدة؛ المنحة ببريده هو؛ تُختم عند اكتمال المقاعد */
    const mineAlready = await safe<any[]>(db.from('portal_role_grants').select('id').eq('invite_id', inv.id).ilike('email', normEmail(user.email)).limit(1), []);
    if (!mineAlready.length) {
      const granted = await grantRoles(db, { email: user.email, user_id: user.id, full_name: user.full_name || null, roles, source: 'group', granted_by: inv.created_by || null, org_id: inv.org_id || null, invite_id: inv.id, note: inv.label ? `دعوة جماعية: ${inv.label}` : null, expires_at: inv.grant_expires_at || null }, cat);
      const uses = (inv.uses || 0) + 1; await db.from('portal_role_invites').update({ uses, accepted_at: uses >= (inv.max_uses || 1) ? now : null }).eq('id', inv.id);
      if (!granted.length) await bridgeLegacy(db, user, roles, cat);
    }
    const all = await myRoles(db, user, cat);
    return { ok: true, roles: all.roles, landing: landingFor(all.roles, cat) };
  }
  if (normEmail(inv.email || '') !== normEmail(user.email)) return { ok: false, error: `هذه الدعوة موجَّهة إلى ${inv.email} — ادخل بالبريد نفسه`, code: 'email_mismatch' };
  for (const role_code of roles) {
    const exists = await safe<any[]>(db.from('portal_role_grants').select('id').ilike('email', normEmail(inv.email || '')).eq('role_code', role_code).is('revoked_at', null).limit(1), []);
    if (!exists.length) await db.from('portal_role_grants').insert({ user_id: user.id, email: normEmail(inv.email || ''), role_code, org_id: inv.org_id || null, granted_by: inv.created_by || null, source: 'invite', invite_id: inv.id, expires_at: inv.grant_expires_at || null });
  }
  await db.from('portal_role_invites').update({ accepted_at: now, accepted_by: user.id }).eq('id', inv.id);
  await bridgeLegacy(db, user, roles, cat);
  if (inv.org_id && roles.includes('ORG_ADMIN')) { const m = await safe<any[]>(db.from('portal_org_members').select('id').eq('user_id', user.id).eq('organization_id', inv.org_id).limit(1), []); if (m.length) await db.from('portal_org_members').update({ role: 'org_admin' }).eq('id', m[0].id); else await safe(db.from('portal_org_members').insert({ user_id: user.id, organization_id: inv.org_id, email: normEmail(user.email), role: 'org_admin', status: 'confirmed', source: 'admin', full_name: user.full_name || null }).select('id'), []); }
  const all = await myRoles(db, user, cat);
  return { ok: true, roles: all.roles, landing: landingFor(all.roles, cat) };
}

/** منح صفات مباشرة (بلا دعوة): من مدير النظام («منح مباشر») أو من النظام (اعتماد هيئة أَثَر → المدرّب/الخبير، دعوة جماعية).
 *  لا يكرّر منحة فعّالة؛ يجسر ENUM القديم إن كان الحساب معروفًا؛ يعيد ما مُنح فعلًا. */
export async function grantRoles(db: any, p: { email: string; user_id?: string | null; full_name?: string | null; roles: string[]; source: 'manual' | 'system' | 'directory' | 'group'; granted_by?: string | null; org_id?: string | null; note?: string | null; invite_id?: string | null; expires_at?: string | null }, catalog?: Role[]): Promise<string[]> {
  const cat = catalog || await loadCatalog(db); const email = normEmail(p.email); if (!email) return [];
  const roles = [...new Set(p.roles)].filter(c => cat.some(r => r.code === c && r.active)); const granted: string[] = [];
  const pairs = await loadConflicts(db); const held = await heldCodesOf(db, email);
  for (const role_code of roles) {
    if (conflictingWith(role_code, held, pairs).length) continue;   /* P88: فصل المهام */
    const exists = await safe<any[]>(db.from('portal_role_grants').select('id,revoked_at,expires_at').ilike('email', email).eq('role_code', role_code).is('revoked_at', null).limit(1), []);
    if (exists.length) continue;
    const { error } = await db.from('portal_role_grants').insert({ user_id: p.user_id || null, email, role_code, org_id: p.org_id || null, granted_by: p.granted_by || null, source: p.source, note: p.note || null, invite_id: p.invite_id || null, expires_at: p.expires_at || null });
    if (!error) { granted.push(role_code); held.push(role_code); }
  }
  if (granted.length && p.user_id) await bridgeLegacy(db, { id: p.user_id, email, full_name: p.full_name || null }, granted, cat);
  return granted;
}
/** صفات هيئة أَثَر بحسب الوجوه: expert → EXPERT · trainer → TRAINER */
export const rolesForFaces = (faces: string[] | null | undefined): string[] => (faces || []).map(f => f === 'trainer' ? 'TRAINER' : f === 'expert' ? 'EXPERT' : '').filter(Boolean);

/** الجسر إلى ENUM القديم: ترقية فقط (ولا تمسّ من هو ADMIN أصلًا) + ضمان صف profiles */
export async function bridgeLegacy(db: any, user: { id: string; email: string; full_name?: string | null }, roles: string[], catalog: Role[]): Promise<string | null> {
  const needed = legacyNeededFor(roles, catalog); if (!needed) return null;
  const prof = await safe<any>(db.from('profiles').select('id,role,full_name').eq('id', user.id).maybeSingle(), null);
  if (!prof) { await safe(db.from('profiles').insert({ id: user.id, email: normEmail(user.email), full_name: user.full_name || normEmail(user.email).split('@')[0], role: needed }).select('id'), []); return needed; }
  if (shouldUpgradeLegacy(prof.role, needed)) { await db.from('profiles').update({ role: needed }).eq('id', user.id); return needed; }
  return null;
}

/* ---------- P87: إشعار الانتهاء (قاعدة البيانات بصلاحية الخدمة) ---------- */
/** إشعارات الانتهاء الظاهرة لهذا الشخص — يعيدها /api/roles لتُعرض مرة واحدة */
export async function endedNoticesOf(db: any, user: { id: string; email: string }, heldRoles: string[], catalog: Role[], nowIso = new Date().toISOString()): Promise<{ notices: Array<EndedNotice & { name_ar: string; name_en: string }> }> {
  const email = normEmail(user.email);
  const rows = await safe<EndedRow[]>(db.from('portal_role_grants').select('id,role_code,revoked_at,expires_at,end_notice_seen_at').or(`user_id.eq.${user.id},email.ilike.${email || 'x@x'}`).is('end_notice_seen_at', null).order('created_at', { ascending: false }).limit(200), []);
  const list = endedNotices(rows, heldRoles, nowIso);
  return { notices: list.map(n => ({ ...n, name_ar: catalog.find(r => r.code === n.role_code)?.name_ar || n.role_code, name_en: catalog.find(r => r.code === n.role_code)?.name_en || n.role_code })) };
}
/** يسجّل أن الشخص رأى الاعتذار — لمنحه هو فقط */
export async function ackEndNotices(db: any, user: { id: string; email: string }, ids: string[]): Promise<number> {
  const clean = ids.filter(i => /^[0-9a-f-]{36}$/i.test(i)); if (!clean.length) return 0;
  const email = normEmail(user.email);
  const { data, error } = await db.from('portal_role_grants').update({ end_notice_seen_at: new Date().toISOString() }).in('id', clean).is('end_notice_seen_at', null).or(`user_id.eq.${user.id},email.ilike.${email || 'x@x'}`).select('id');
  return error ? 0 : (data || []).length;
}

/* ---------- P88: فصل المهام ومنع التداخل (دوال خالصة + قاعدة البيانات) ---------- */
const pk = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const nameOfCode = (code: string, catalog: Role[] = SYSTEM_ROLES) => catalog.find(r => r.code === code)?.name_ar || code;
/** رسالة التعارض بلغة الشاشة */
export const sepMessage = (a: string, b: string, catalog: Role[] = SYSTEM_ROLES) => `«${nameOfCode(a, catalog)}» و«${nameOfCode(b, catalog)}» لا يجتمعان لشخص واحد (فصل المهام)`;
/** الأزواج المتعارضة داخل مجموعة أدوار */
export function separationViolations(codes: string[], pairs: Array<[string, string]> = SEPARATION_PAIRS_P88): Array<[string, string]> {
  const set = new Set(pairs.map(([a, b]) => pk(a, b))); const u = [...new Set(codes)]; const out: Array<[string, string]> = [];
  for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) if (set.has(pk(u[i], u[j]))) out.push([u[i], u[j]]);
  return out;
}
/** أدوار يحملها الشخص وتتعارض مع الدور المطلوب */
export const conflictingWith = (code: string, held: string[], pairs: Array<[string, string]> = SEPARATION_PAIRS_P88): string[] =>
  held.filter(h => h !== code && pairs.some(([a, b]) => pk(a, b) === pk(code, h)));
/** تداخل المهام: مهمة مطلوبة تملكها صفة فعّالة أخرى. مدير النظام مستثنى (يملك كل شيء بالتعريف). */
export function taskOverlaps(perms: string[], selfCode: string | null, catalog: Role[]): Array<{ task: string; owner: string }> {
  const out: Array<{ task: string; owner: string }> = [];
  for (const r of catalog) {
    if (!r.active || r.code === selfCode || (ADMIN_OWNERS as readonly string[]).includes(r.code)) continue;
    for (const p of r.permissions || []) if (p !== '*' && perms.includes(p)) out.push({ task: p, owner: r.code });
  }
  return out;
}
/** خريطة المهام للأدوار المخصّصة: الصاحب الفعّال، أو مدير النظام والمالك التقني إن أُلغي الدور */
export function taskOwners(catalog: Role[]): Array<{ task: string; role: string; owner: string[]; reverted: boolean }> {
  const rows: Array<{ task: string; role: string; owner: string[]; reverted: boolean }> = [];
  for (const r of catalog) { if (r.is_system) continue; for (const t of r.permissions || []) rows.push({ task: t, role: r.code, owner: r.active ? [r.code] : [...ADMIN_OWNERS], reverted: !r.active }); }
  return rows;
}
/** دور مخصّص فعّال بلا مهام = يُلغى */
export const roleWithoutTasks = (r: Pick<Role, 'permissions' | 'is_system' | 'active'>) => !r.is_system && r.active && !(r.permissions || []).some(p => p && p !== '*');
export const rolesWithoutTasks = (catalog: Role[]) => catalog.filter(roleWithoutTasks).map(r => r.code);
/** لا دور بلا مهام */
export const checkRoleTasks = (perms: string[]): { ok: true } | { ok: false; error: string } =>
  perms.some(p => p && p !== '*') ? { ok: true } : { ok: false, error: 'لا دور بلا مهام — حدّد مهمة واحدة على الأقل' };

/** الأزواج المتعارضة (من الجدول؛ وإن تعذّر القراءة فالنسخة المعتمدة في الكود) */
export async function loadConflicts(db: any): Promise<Array<[string, string]>> {
  const rows = await safe<any[]>(db.from('portal_role_conflicts').select('role_a,role_b'), []);
  return rows.length ? rows.map(r => [r.role_a, r.role_b] as [string, string]) : SEPARATION_PAIRS_P88;
}
/** الأدوار الفعّالة التي يحملها شخص (بالبريد، قبل الربط بالحساب أيضًا) */
export async function heldCodesOf(db: any, email: string, nowIso = new Date().toISOString()): Promise<string[]> {
  const rows = await safe<any[]>(db.from('portal_role_grants').select('id,role_code,revoked_at,expires_at').ilike('email', normEmail(email)).is('revoked_at', null).limit(200), []);
  return [...new Set(activeGrants(rows as Grant[], nowIso).map(g => g.role_code))];
}
/** إلغاء دور: يُعطَّل (لا حذف)، تُسحب منحه بسبب موثّق، وتؤول مهامه إلى مدير النظام */
export async function cancelRole(db: any, code: string, actor: { id: string; email: string } | null, reason: string): Promise<{ ok: true; revoked: number; tasks: string[] } | { ok: false; error: string }> {
  const now = new Date().toISOString();
  const up = await db.from('portal_roles').update({ active: false, cancelled_at: now, cancel_reason: reason.slice(0, 200) }).eq('code', code).eq('is_system', false).select('code,permissions');
  if (up.error) return { ok: false, error: up.error.message };
  if (!up.data?.length) return { ok: false, error: 'دور غير قابل للإلغاء' };
  const rv = await db.from('portal_role_grants').update({ revoked_at: now, revoked_by: actor?.id || null, revoke_reason: `role_cancelled:${code}` }).eq('role_code', code).is('revoked_at', null).select('id');
  return { ok: true, revoked: (rv.data || []).length, tasks: up.data[0].permissions || [] };
}

