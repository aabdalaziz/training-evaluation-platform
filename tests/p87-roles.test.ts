// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/** P87 — أدوار الشراكات والعلاقات والتسويق والاعتماد والمساحة الحرة + مدّة الدور + اعتذار الانتهاء */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SYSTEM_ROLES, NEW_ROLES_P87, DEFAULT_TERM_DAYS, MAX_TERM_DAYS, NOTICE_WINDOW_DAYS, minTerm, resolveGrantEnd, endedNotices, endNoticeText, validateRole, validateInvite, rolesOf, roleCodeOk } from '../lib/portal/roles';

const NOW = '2027-03-01T09:00:00Z';
const DAY = 86400000;
const CATALOG = [...SYSTEM_ROLES, ...NEW_ROLES_P87];
const plus = (days: number) => new Date(Date.parse(NOW) + days * DAY).toISOString();
const minus = (days: number) => new Date(Date.parse(NOW) - days * DAY).toISOString();

test('P87 catalog: خمسة أدوار جديدة بالأسماء المعتمدة، مخصّصة، بمهام، بلا جسر ولا طاقم', () => {
  assert.deepEqual(NEW_ROLES_P87.map(r => r.name_ar), ['منسق الشراكات', 'مدير العلاقات', 'مدير التسويق الإلكتروني', 'مدير الاعتماد والنشر', 'مدير المساحة الحرة']);
  assert.equal(new Set(NEW_ROLES_P87.map(r => r.code)).size, 5, 'unique codes');
  assert.ok(NEW_ROLES_P87.every(r => roleCodeOk(r.code) && !r.is_system && r.active), 'custom + active');
  assert.ok(NEW_ROLES_P87.every(r => r.permissions.length > 0 && !r.is_staff && r.legacy_role === null), 'tasks defined (P88); no staff flag, no legacy bridge');
  assert.ok(NEW_ROLES_P87.every(r => r.term_days === DEFAULT_TERM_DAYS && r.landing === '/me'), 'term + landing');
  assert.ok(NEW_ROLES_P87.every(r => !SYSTEM_ROLES.some(s => s.code === r.code)), 'no clash with system codes');
});

test('P87 validateRole: تقبل مدة الدور وترفض ما خارج 1..1095', () => {
  const ok = validateRole({ code: 'relations_manager', name_ar: 'مدير العلاقات', name_en: 'Relations manager', scope: 'platform', landing: '/me', term_days: 180 });
  assert.equal(ok.ok, true); if (ok.ok) { assert.equal(ok.role.code, 'RELATIONS_MANAGER'); assert.equal(ok.role.term_days, 180); }
  const none = validateRole({ code: 'X_ROLE_NONE', name_ar: 'دور', name_en: 'Role' });
  assert.equal(none.ok && none.role.term_days, null, 'no term = null');
  assert.equal(validateRole({ code: 'X_ROLE_BAD', name_ar: 'دور', term_days: 0 }).ok, false, 'zero rejected');
  assert.equal(validateRole({ code: 'X_ROLE_BIG', name_ar: 'دور', term_days: MAX_TERM_DAYS + 1 }).ok, false, 'over max rejected');
});

test('P87 resolveGrantEnd: تاريخ صريح = آخر يوم بتوقيت الرياض، والمدة الافتراضية، وبلا مدة = بلا انتهاء', () => {
  const now = new Date(NOW);
  const d = resolveGrantEnd({ requested: '2027-09-16', now });
  assert.deepEqual(d, { ok: true, expires_at: '2027-09-16T20:59:59.000Z' }, 'end of 16 Sep Riyadh = 20:59:59Z');
  const t = resolveGrantEnd({ term_days: 365, now });
  assert.ok(t.ok && t.expires_at === new Date(now.getTime() + 365 * DAY).toISOString(), 'term default');
  assert.deepEqual(resolveGrantEnd({ now }), { ok: true, expires_at: null }, 'no term no end');
  assert.equal(resolveGrantEnd({ requested: '2027-02-01', now }).ok, false, 'past date rejected');
  assert.equal(resolveGrantEnd({ requested: 'ليس تاريخًا', now }).ok, false, 'garbage rejected');
  assert.equal(resolveGrantEnd({ requested: '2035-01-01', now }).ok, false, 'beyond max rejected');
  assert.equal(minTerm(['RELATIONS_MANAGER', 'EXPERT'], CATALOG), 365, 'minTerm ignores roles without term');
  assert.equal(minTerm(['EXPERT'], CATALOG), null, 'no term anywhere = null');
});

test('P87 validateInvite: التاريخ الصريح يُقدَّم على المدة الافتراضية، وبلا تاريخ تُطبَّق المدة، ويُرفض الماضي', () => {
  const base = { email: 'a@example.sa', roles: ['FREE_SPACE_MANAGER'] };
  const dflt = validateInvite(base, CATALOG);
  assert.equal(dflt.ok, true); if (dflt.ok) assert.ok(dflt.grant_expires_at && Date.parse(dflt.grant_expires_at) > Date.now(), 'default term applied');
  const explicit = validateInvite({ ...base, expires_at: '2028-01-31' }, CATALOG);
  assert.equal(explicit.ok && explicit.grant_expires_at, '2028-01-31T20:59:59.000Z', 'explicit date = end of that day in Riyadh');
  const past = validateInvite({ ...base, expires_at: '2000-01-01' }, CATALOG);
  assert.equal(past.ok, false, 'past rejected');
  const sys = validateInvite({ email: 'b@example.sa', roles: ['EXPERT'] }, CATALOG);
  assert.equal(sys.ok && sys.grant_expires_at, null, 'system role without term = no end (unchanged behaviour)');
  const group = validateInvite({ kind: 'group', label: 'ورشة الاعتماد', max_uses: 5, roles: ['ACCREDITATION_PUBLISHING_MANAGER'] }, CATALOG);
  assert.equal(group.ok && typeof group.grant_expires_at, 'string', 'group invite also gets an end');
});

test('P87 endedNotices: منتهٍ أو مسحوب يُعرض، والنشط لا، والمعروض لا يتكرر، ويسقط بعد النافذة', () => {
  const rows = [
    { id: 'a', role_code: 'RELATIONS_MANAGER', expires_at: minus(2), revoked_at: null, end_notice_seen_at: null },           // منتهٍ قبل يومين
    { id: 'b', role_code: 'FREE_SPACE_MANAGER', expires_at: plus(30), revoked_at: minus(1), end_notice_seen_at: null },      // مسحوب الآن
    { id: 'c', role_code: 'PARTNERSHIP_COORDINATOR', expires_at: plus(30), revoked_at: null, end_notice_seen_at: null },     // نشط
    { id: 'd', role_code: 'DIGITAL_MARKETING_MANAGER', expires_at: minus(3), revoked_at: null, end_notice_seen_at: minus(1) }, // رآه
    { id: 'e', role_code: 'ACCREDITATION_PUBLISHING_MANAGER', expires_at: minus(NOTICE_WINDOW_DAYS + 5), revoked_at: null, end_notice_seen_at: null }, // قديم جدًا
    { id: 'f', role_code: 'RELATIONS_MANAGER', expires_at: minus(10), revoked_at: null, end_notice_seen_at: null },          // مكرر لنفس الدور
  ];
  const out = endedNotices(rows, [], NOW);
  assert.deepEqual(out.map(n => n.role_code).sort(), ['FREE_SPACE_MANAGER', 'RELATIONS_MANAGER'], 'only ended-unseen-recent, one per role');
  const rel = out.find(n => n.role_code === 'RELATIONS_MANAGER')!;
  assert.deepEqual(rel.ids.sort(), ['a', 'f'].sort(), 'all grant ids of the role are acknowledged together');
  assert.equal(rel.reason, 'expired'); assert.equal(out.find(n => n.role_code === 'FREE_SPACE_MANAGER')!.reason, 'revoked');
});

test('P87 endedNotices: لا اعتذار لمن ما زال يملك الدور من منحة أخرى', () => {
  const rows = [{ id: 'a', role_code: 'RELATIONS_MANAGER', expires_at: minus(2), revoked_at: null, end_notice_seen_at: null }];
  assert.deepEqual(endedNotices(rows, ['RELATIONS_MANAGER'], NOW), [], 'still held → no apology');
});

test('P87 rolesOf: المنحة المنتهية لا تُحتسب، والنشطة تُحتسب', () => {
  const g = (role_code: string, extra: any = {}) => ({ id: role_code, user_id: 'u', email: 'a@b.sa', role_code, org_id: null, source: 'manual', created_at: NOW, revoked_at: null, expires_at: null, ...extra });
  assert.deepEqual(rolesOf({ grants: [g('RELATIONS_MANAGER', { expires_at: minus(1) })], nowIso: NOW, catalog: CATALOG }), ['PARTICIPANT'], 'expired → participant only');
  assert.deepEqual(rolesOf({ grants: [g('RELATIONS_MANAGER', { expires_at: plus(1) })], nowIso: NOW, catalog: CATALOG }), ['RELATIONS_MANAGER'], 'active → role');
});

test('P87 endNoticeText: اعتذار بالعربية أولًا ثم الإنجليزية، ويختلف للانتهاء عن السحب، ولا يحمل سببًا داخليًا', () => {
  const e = endNoticeText({ name_ar: 'مدير العلاقات', name_en: 'Relations manager', reason: 'expired', date_ar: '١٦ سبتمبر ٢٠٢٧', date_en: '16 September 2027' });
  assert.ok(e.body_ar.includes('مدير العلاقات') && e.body_ar.includes('نعتذر'), 'arabic apology names the role');
  assert.ok(e.body_en.includes('Relations manager') && /apologi[sz]e/.test(e.body_en), 'english apology');
  const r = endNoticeText({ name_ar: 'مدير المساحة الحرة', name_en: 'Free space manager', reason: 'revoked', date_ar: 'x', date_en: 'y' });
  assert.notEqual(r.title_ar, e.title_ar, 'revoked differs from expired');
  assert.ok(!/reason|سبب/i.test(r.body_ar + r.body_en), 'internal revoke reason is never shown');
});

test('P87 SQL: الترحيل idempotent ويضيف الأعمدة والأدوار الخمسة بلا صلاحيات، وفيه تشخيص union واحد', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20271207_portal_p87_roles_terms.sql', import.meta.url), 'utf8');
  for (const c of ['term_days', 'end_notice_seen_at', 'grant_expires_at']) assert.ok(sql.includes(`add column if not exists ${c}`), c);
  for (const r of NEW_ROLES_P87) assert.ok(sql.includes(`'${r.code}'`), r.code);
  assert.ok(sql.includes('on conflict (code) do nothing'), 'idempotent seed');
  assert.equal((sql.match(/union all/g) || []).length, 4, 'one diagnostic union (5 checks)');
  assert.ok(!/drop\s+table|truncate|delete\s+from/i.test(sql), 'no destructive statements');
});
