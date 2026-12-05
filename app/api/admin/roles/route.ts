// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * P42-أ — إدارة الأدوار بالدعوة: /api/admin/roles
 *  GET  → { roles, grants, invites, orgs, me }      (الطاقم يقرأ؛ مدير النظام وحده يكتب)
 *  POST actions:
 *   invite        {email, full_name?, roles[], org_id?, message?}  → دعوة برمز لمرة واحدة (14 يومًا) + رابط /join/<token> يُعرض مرة واحدة
 *                 {kind:'group', label, max_uses, roles[], message?} → دعوة جماعية بـQR (P42-ب): رمز واحد بعدد مقاعد، كل داخل يأخذ مقعدًا ببريده
 *   grant         {email, roles[], org_id?, note?}                 → منحة مباشرة بلا دعوة (لمن هو داخل أصلًا)
 *   revoke        {grant_id, reason?}                              → سحب فوري
 *   revoke_invite {invite_id}
 *   role_create   {code, name_ar, name_en, scope, landing, permissions, is_staff, legacy_role} → دور مخصّص «حسب الاحتياج»
 *   role_toggle   {code, active}
 *   role_update   {code, name_ar?, name_en?, landing?, permissions?, is_staff?, term_days?} → تعديل دور مخصّص (لا النظامي)  [P87]
 *  P88 «فصل المهام»: لا يجتمع شخص على دورين متعارضين (الفصل التام بين الخمسة) · لا تتداخل مهمة بين صفتين فعّالتين · لا دور بلا مهام؛ الملغى تؤول مهامه إلى مدير النظام.
 *   enforce_tasks {} → يلغي كل دور مخصّص فعّال بلا مهام (ويُسحب منحه بسبب موثّق).
 *  P87: invite/grant تقبل expires_at (YYYY-MM-DD = آخر يوم بتوقيت الرياض) — بلا تاريخ تُطبَّق مدة الدور الافتراضية — وتجديد منحة منتهية بتاريخ جديد.
 *  كل كتابة تُسجَّل في درع أَثَر (portal_security_events) — «الإنسان يقرّر».
 */
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { readJson, crossSiteBrowserWrite } from '../../../../lib/shield/body';
import { loadCatalog, validateInvite, validateRole, newInviteToken, inviteUrl, inviteState, myRoles, isAdminRoles, isStaffRoles, normEmail, bridgeLegacy, INVITE_DAYS, MAX_TERM_DAYS, loadConflicts, heldCodesOf, separationViolations, sepMessage, taskOverlaps, taskOwners, rolesWithoutTasks, checkRoleTasks, cancelRole, activeGrants, ADMIN_OWNERS, type Grant, type Invite } from '../../../../lib/portal/roles';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;
const bad = (m: string, s = 400) => NextResponse.json({ success: false, error: m }, { status: s });
const noStore: typeof fetch = (i, init) => fetch(i, { ...(init || {}), cache: 'no-store' });

async function ctx(req: Request) {
  const U = process.env.NEXT_PUBLIC_SUPABASE_URL, A = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, S = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!U || !A || !S) return { error: bad('إعدادات الخادم غير مكتملة', 500) };
  const db = createClient(U, S, { auth: { persistSession: false }, global: { fetch: noStore } });
  const auth = req.headers.get('authorization') || ''; const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''; if (!token) return { error: bad('يلزم تسجيل الدخول', 401) };
  const userDb = createClient(U, A, { global: { headers: { Authorization: `Bearer ${token}` }, fetch: noStore } }); const { data } = await userDb.auth.getUser(token); if (!data?.user) return { error: bad('جلسة غير صالحة', 401) };
  const user = { id: data.user.id, email: normEmail(data.user.email || ''), full_name: String((data.user.user_metadata as any)?.full_name || '') || null };
  const catalog = await loadCatalog(db); const mine = await myRoles(db, user, catalog);
  if (!isStaffRoles(mine.roles, catalog) && !isAdminRoles(mine.roles)) return { error: bad('غير مصرّح — للطاقم فقط', 403) };
  return { db, user, catalog, mine, admin: isAdminRoles(mine.roles) };
}
const siteOf = (req: Request) => (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/+$/, '');
async function audit(db: any, user: { id: string; email: string }, kind: string, detail: Record<string, unknown>) {
  try { await db.from('portal_security_events').insert({ kind: `roles_${kind}`, severity: 'info', actor: user.email, user_id: user.id, meta: detail }); } catch { /* سجلّ اختياري */ }
}

export async function GET(req: Request) {
  const c = await ctx(req); if ('error' in c) return c.error; const { db, catalog, mine, admin } = c; const now = new Date().toISOString();
  const [grants, invites, orgs] = await Promise.all([
    db.from('portal_role_grants').select('*').is('revoked_at', null).order('created_at', { ascending: false }).limit(500).then((r: any) => (r.data || []) as Grant[]),
    db.from('portal_role_invites').select('id,email,full_name,role_codes,org_id,message,expires_at,accepted_at,revoked_at,created_at,kind,max_uses,uses,label').order('created_at', { ascending: false }).limit(200).then((r: any) => (r.data || []) as Invite[]),
    db.from('portal_organizations').select('id,name_ar,name_en').eq('active', true).order('name_ar').limit(300).then((r: any) => r.data || []),
  ]);
  /* P88: فصل المهام — الأزواج، خريطة المهام، الأدوار بلا مهام، وأي شخص يحمل دورين متعارضين (يجب أن تكون 0) */
  const pairs = await loadConflicts(db);
  const act = activeGrants(grants, now); const byEmail = new Map<string, string[]>();
  for (const g of act) byEmail.set(g.email, [...(byEmail.get(g.email) || []), g.role_code]);
  const violations = [...byEmail.entries()].flatMap(([email, codes]) => separationViolations(codes, pairs).map(([a, b]) => ({ email, roles: [a, b] })));
  return NextResponse.json({ success: true, roles: catalog, grants, invites: invites.map(i => ({ ...i, state: inviteState(i, now) })), orgs, me: { roles: mine.roles, admin }, invite_days: INVITE_DAYS, separation: { pairs, violations, task_owners: taskOwners(catalog), without_tasks: rolesWithoutTasks(catalog) } });
}

export async function POST(req: Request) {
  const c = await ctx(req); if ('error' in c) return c.error; const { db, user, catalog, admin } = c;
  if (crossSiteBrowserWrite(req)) return bad('origin_not_allowed', 403);
  const rj = await readJson(req); if (!rj.ok) return bad(rj.error, rj.status); const body = rj.body || {};
  const action = String(body.action || '');
  if (!admin) return bad('هذه العملية لمدير النظام فقط', 403);
  const now = new Date().toISOString();

  if (action === 'invite' || action === 'grant') {
    const v = validateInvite(body, catalog); if (!v.ok) return bad(v.error);
    if (v.kind === 'personal') {
      /* P88: فصل المهام قبل أي كتابة */
      const pairs = await loadConflicts(db); const held = await heldCodesOf(db, v.email);
      const sep = separationViolations([...new Set([...held, ...v.roles])], pairs).filter(([a, b]) => v.roles.includes(a) || v.roles.includes(b));
      if (sep.length) return bad(sepMessage(sep[0][0], sep[0][1], catalog));
    }
    if (action === 'grant') {
      const made: string[] = [];
      for (const role_code of v.roles) {
        const exists = await db.from('portal_role_grants').select('id').ilike('email', v.email).eq('role_code', role_code).is('revoked_at', null).limit(1).then((r: any) => r.data || []);
        if (exists.length) {
          /* P87: تجديد منحة قائمة (أو منتهية) بتاريخ جديد — ويُعاد الإشعار ليُعرض عند الانتهاء القادم */
          if (v.grant_expires_at) { await db.from('portal_role_grants').update({ expires_at: v.grant_expires_at, end_notice_seen_at: null }).eq('id', exists[0].id); made.push(role_code); }
          continue;
        }
        const { error } = await db.from('portal_role_grants').insert({ email: v.email, role_code, org_id: v.org_id, granted_by: user.id, source: 'manual', note: body.note ? String(body.note).slice(0, 300) : null, expires_at: v.grant_expires_at }); if (error) return bad(error.message);
        made.push(role_code);
      }
      /* إن كان صاحب البريد مسجَّلًا بالفعل نربط المنحة ونرفع الجسر فورًا */
      const prof = await db.from('profiles').select('id,role').ilike('email', v.email).maybeSingle().then((r: any) => r.data || null);
      if (prof?.id) { await db.from('portal_role_grants').update({ user_id: prof.id }).ilike('email', v.email).is('user_id', null); await bridgeLegacy(db, { id: prof.id, email: v.email }, v.roles, catalog); }
      await audit(db, user, 'grant', { email: v.email, roles: v.roles, org_id: v.org_id, made });
      return NextResponse.json({ success: true, granted: made, already: v.roles.filter(r => !made.includes(r)) });
    }
    const { token, hash } = newInviteToken();
    const { data, error } = await db.from('portal_role_invites').insert({ token_hash: hash, email: v.kind === 'group' ? null : v.email, full_name: v.full_name, role_codes: v.roles, org_id: v.org_id, message: v.message, created_by: user.id, expires_at: new Date(Date.now() + INVITE_DAYS * 86400000).toISOString(), kind: v.kind, max_uses: v.max_uses, uses: 0, label: v.label, grant_expires_at: v.grant_expires_at }).select('id,expires_at').single();
    if (error || !data) return bad(error?.message || 'تعذّر إنشاء الدعوة');
    await audit(db, user, v.kind === 'group' ? 'invite_group' : 'invite', { email: v.email || null, roles: v.roles, org_id: v.org_id, invite_id: data.id, max_uses: v.max_uses, label: v.label });
    const names = v.roles.map(r => catalog.find(x => x.code === r)?.name_ar || r);
    const url = inviteUrl(siteOf(req), token);
    const text = v.kind === 'group'
      ? `السلام عليكم،\nدعوة «${v.label}» للانضمام إلى بوّابة أَثَر بصفة: ${names.join(' · ')}.\n${v.message ? v.message + '\n' : ''}امسح رمز QR أو افتح الرابط وادخل ببريدك:\n${url}\n(${v.max_uses} مقعدًا · صالحة ${INVITE_DAYS} يومًا)`
      : `السلام عليكم${v.full_name ? ' ' + v.full_name : ''}،\nدعوة للانضمام إلى بوّابة أَثَر بصفة: ${names.join(' · ')}.\n${v.message ? v.message + '\n' : ''}افتح الرابط وادخل بالبريد ${v.email}:\n${url}\n(صالح ${INVITE_DAYS} يومًا)`;
    return NextResponse.json({ success: true, invite_id: data.id, url, text, expires_at: data.expires_at, kind: v.kind, max_uses: v.max_uses, label: v.label });
  }
  if (action === 'revoke') {
    const id = String(body.grant_id || ''); if (!id) return bad('معرّف المنحة مطلوب');
    const { data, error } = await db.from('portal_role_grants').update({ revoked_at: now, revoked_by: user.id, revoke_reason: body.reason ? String(body.reason).slice(0, 300) : null }).eq('id', id).is('revoked_at', null).select('id,email,role_code'); if (error) return bad(error.message);
    if (!data?.length) return bad('المنحة غير موجودة أو مسحوبة', 404);
    await audit(db, user, 'revoke', { grant_id: id, email: data[0].email, role: data[0].role_code, reason: body.reason || null });
    return NextResponse.json({ success: true });
  }
  if (action === 'revoke_invite') {
    const id = String(body.invite_id || ''); const { data, error } = await db.from('portal_role_invites').update({ revoked_at: now }).eq('id', id).is('accepted_at', null).is('revoked_at', null).select('id'); if (error) return bad(error.message);
    if (!data?.length) return bad('الدعوة غير موجودة أو لم تعد معلّقة', 404); await audit(db, user, 'revoke_invite', { invite_id: id }); return NextResponse.json({ success: true });
  }
  if (action === 'role_create') {
    const v = validateRole(body); if (!v.ok) return bad(v.error);
    const exists = catalog.some(r => r.code === v.role.code); if (exists) return bad('الرمز مستخدم');
    const tk = checkRoleTasks(v.role.permissions); if (!tk.ok) return bad(tk.error);
    const ov = taskOverlaps(v.role.permissions, null, catalog); if (ov.length) return bad(`تداخل في المهام: «${ov[0].task}» تملكها «${catalog.find(r => r.code === ov[0].owner)?.name_ar || ov[0].owner}» — لكل مهمة صاحب واحد`);
    const { error } = await db.from('portal_roles').insert({ ...v.role, is_system: false, active: true, sort: 200, created_by: user.id }); if (error) return bad(error.message);
    await audit(db, user, 'role_create', { code: v.role.code, name_ar: v.role.name_ar, is_staff: v.role.is_staff }); return NextResponse.json({ success: true, code: v.role.code });
  }
  if (action === 'role_update') {
    /* P87: تعديل دور مخصّص — الصلاحيات والمدة والوجهة. الأدوار النظامية لا تُعدَّل من هنا. */
    const code = String(body.code || '').toUpperCase(); const r = catalog.find(x => x.code === code); if (!r) return bad('دور غير معروف', 404); if (r.is_system) return bad('الأدوار النظامية لا تُعدَّل من هنا');
    const patch: Record<string, unknown> = {};
    if (body.name_ar !== undefined) { const v = String(body.name_ar || '').trim().slice(0, 80); if (v.length < 2) return bad('الاسم الرسمي بالعربية مطلوب'); patch.name_ar = v; }
    if (body.name_en !== undefined) patch.name_en = String(body.name_en || '').trim().slice(0, 80) || code;
    if (body.landing !== undefined) { const l = String(body.landing || ''); if (!/^\/[a-z0-9/_-]*$/i.test(l)) return bad('الصفحة الرئيسة تبدأ بـ /'); patch.landing = l; }
    if (body.is_staff !== undefined) patch.is_staff = !!body.is_staff;
    if (body.permissions !== undefined) patch.permissions = [...new Set((Array.isArray(body.permissions) ? body.permissions : String(body.permissions || '').split(/[,\s،]+/)).map((p: any) => String(p || '').trim().toLowerCase()).filter((p: string) => /^[a-z_]+(\.[a-z_*]+)?$/.test(p)))];
    if (body.term_days !== undefined) { const td = body.term_days == null || body.term_days === '' ? null : Math.floor(Number(body.term_days)); if (td !== null && !(td >= 1 && td <= MAX_TERM_DAYS)) return bad(`مدة الدور بين 1 و${MAX_TERM_DAYS} يومًا`); patch.term_days = td; }
    if (patch.permissions !== undefined) {
      const perms = patch.permissions as string[];
      if (!perms.length) {
        /* P88: لا مهام بعد التعديل = الدور يُلغى وتؤول مهامه إلى مدير النظام */
        const c = await cancelRole(db, code, user, 'لا مهام بعد التعديل'); if (!c.ok) return bad(c.error);
        await audit(db, user, 'role_cancel', { code, reason: 'no_tasks', revoked: c.revoked }); return NextResponse.json({ success: true, code, cancelled: true, revoked: c.revoked, reverted_to: [...ADMIN_OWNERS] });
      }
      const ov = taskOverlaps(perms, code, catalog); if (ov.length) return bad(`تداخل في المهام: «${ov[0].task}» تملكها «${catalog.find(r => r.code === ov[0].owner)?.name_ar || ov[0].owner}» — لكل مهمة صاحب واحد`);
    }
    if (!Object.keys(patch).length) return bad('لا تغييرات');
    const { error } = await db.from('portal_roles').update(patch).eq('code', code); if (error) return bad(error.message);
    await audit(db, user, 'role_update', { code, fields: Object.keys(patch) }); return NextResponse.json({ success: true, code });
  }
  if (action === 'role_toggle') {
    const code = String(body.code || '').toUpperCase(); const r = catalog.find(x => x.code === code); if (!r) return bad('دور غير معروف', 404); if (r.is_system) return bad('الأدوار النظامية لا تُعطَّل');
    if (!body.active) {
      /* P88: التعطيل إلغاء فعلي — تُسحب المنح بسبب موثّق ليظهر الاعتذار، وتؤول المهام إلى مدير النظام والمالك التقني */
      const c = await cancelRole(db, code, user, 'تعطيل يدوي'); if (!c.ok) return bad(c.error);
      await audit(db, user, 'role_cancel', { code, reason: 'manual', revoked: c.revoked }); return NextResponse.json({ success: true, cancelled: true, revoked: c.revoked, reverted_to: [...ADMIN_OWNERS] });
    }
    if (!(r.permissions || []).some(p => p && p !== '*')) return bad('لا يُفعَّل دور بلا مهام — أضف مهمة أولًا');
    const ov = taskOverlaps(r.permissions || [], code, catalog); if (ov.length) return bad(`تداخل في المهام: «${ov[0].task}» تملكها «${catalog.find(x => x.code === ov[0].owner)?.name_ar || ov[0].owner}»`);
    const { error } = await db.from('portal_roles').update({ active: true, cancelled_at: null, cancel_reason: null }).eq('code', code); if (error) return bad(error.message);
    await audit(db, user, 'role_toggle', { code, active: true }); return NextResponse.json({ success: true });
  }
  if (action === 'enforce_tasks') {
    /* P88: كل دور مخصّص فعّال بلا مهام يُلغى (لا حذف) */
    const codes = rolesWithoutTasks(catalog); const done: string[] = [];
    for (const c of codes) { const r = await cancelRole(db, c, user, 'لا مهام'); if (r.ok) done.push(c); }
    await audit(db, user, 'enforce_tasks', { cancelled: done }); return NextResponse.json({ success: true, cancelled: done });
  }
  return bad('إجراء غير معروف');
}
