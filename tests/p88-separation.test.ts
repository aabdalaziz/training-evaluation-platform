// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/** P88 — فصل المهام ومنع التداخل: الفصل التام بين الأدوار، مهمة لها صاحب واحد، لا دور بلا مهام، وما يؤول إلى مدير النظام */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SYSTEM_ROLES, NEW_ROLES_P87, TASKS_P88, BASELINE_PERMS, hasPermission, SEPARATION_PAIRS_P88, ADMIN_OWNERS, separationViolations, conflictingWith, taskOverlaps, taskOwners, rolesWithoutTasks, roleWithoutTasks, checkRoleTasks, validateInvite, sepMessage, type Role } from '../lib/portal/roles';

const NOW = '2027-03-01T09:00:00Z';
const CATALOG: Role[] = [...SYSTEM_ROLES, ...NEW_ROLES_P87];
const FIVE = Object.keys(TASKS_P88);
const custom = (code: string, permissions: string[], active = true): Role => ({ code, name_ar: code, name_en: code, scope: 'platform', landing: '/me', permissions, is_staff: false, legacy_role: null, is_system: false, active, sort: 300, term_days: 365 });

test('P88 مهام الأدوار الخمسة: كل دور له مهامه، وكل مهمة لها صاحب واحد فقط', () => {
  const all = FIVE.flatMap(c => TASKS_P88[c]);
  assert.equal(new Set(all).size, all.length, 'no task shared among the five');
  for (const c of FIVE) assert.ok(TASKS_P88[c].length >= 1, `${c} has tasks`);
  for (const r of NEW_ROLES_P87) assert.deepEqual(r.permissions, TASKS_P88[r.code], `${r.code} permissions = its tasks`);
});

test('P88 الفصل التام: 10 أزواج من الأدوار الخمسة متعارضة، ولا يتعارض دور مع نفسه', () => {
  assert.equal(SEPARATION_PAIRS_P88.length, 10);
  for (let i = 0; i < FIVE.length; i++) for (let j = i + 1; j < FIVE.length; j++) {
    assert.equal(separationViolations([FIVE[i], FIVE[j]]).length, 1, `${FIVE[i]} + ${FIVE[j]} conflict`);
  }
  assert.deepEqual(separationViolations(['RELATIONS_MANAGER', 'RELATIONS_MANAGER']), [], 'same role is not a conflict');
  assert.deepEqual(separationViolations(['ACCREDITATION_PUBLISHING_MANAGER']), [], 'single role is fine');
});

test('P88 الفصل: المدير الإداري (ADMIN) والأدوار النظامية لا تتعارض بالقاعدة الجديدة', () => {
  assert.deepEqual(separationViolations(['ADMIN', 'FREE_SPACE_MANAGER']), [], 'admin not in pairs');
  assert.deepEqual(separationViolations(['EXPERT', 'TRAINER']), [], 'system roles not in the new pairs');
});

test('P88 conflictingWith: يكشف التعارض مع ما يحمله الشخص', () => {
  assert.deepEqual(conflictingWith('FREE_SPACE_MANAGER', ['ACCREDITATION_PUBLISHING_MANAGER', 'EXPERT']), ['ACCREDITATION_PUBLISHING_MANAGER']);
  assert.deepEqual(conflictingWith('EXPERT', ['ACCREDITATION_PUBLISHING_MANAGER']), []);
  assert.ok(sepMessage('FREE_SPACE_MANAGER', 'ACCREDITATION_PUBLISHING_MANAGER', CATALOG).includes('فصل المهام'));
});

test('P88 validateInvite: يرفض دعوة تجمع دورين متعارضين، ويقبل دورًا مخصّصًا مع دور نظامي غير متعارض', () => {
  const bad = validateInvite({ email: 'a@example.sa', roles: ['ACCREDITATION_PUBLISHING_MANAGER', 'FREE_SPACE_MANAGER'] }, CATALOG);
  assert.equal(bad.ok, false, 'conflicting pair rejected');
  if (!bad.ok) assert.ok(bad.error.includes('فصل المهام'));
  const anyPair = validateInvite({ email: 'a@example.sa', roles: ['PARTNERSHIP_COORDINATOR', 'FREE_SPACE_MANAGER'] }, CATALOG);
  assert.equal(anyPair.ok, false, 'any two of the five are separated (complete separation)');
  const single = validateInvite({ email: 'a@example.sa', roles: ['PARTNERSHIP_COORDINATOR', 'EXPERT'] }, CATALOG);
  assert.equal(single.ok, true, 'a custom role with a non-conflicting system role is fine');
});

test('P88 تداخل المهام: مهمة تملكها صفة فعّالة أخرى تُرفض، والمهمة الجديدة الخاصة تُقبل', () => {
  assert.deepEqual(taskOverlaps(['reports.read'], null, CATALOG).map(x => x.owner), ['LEADERSHIP'], 'reports.read has one owner (LEADERSHIP)');
  assert.deepEqual(taskOverlaps(['partnerships.pipeline'], 'PARTNERSHIP_COORDINATOR', CATALOG), [], 'own task is not overlap');
  assert.deepEqual(taskOverlaps(['freespace.write'], 'FREE_SPACE_MANAGER', CATALOG), [], 'self is excluded');
  assert.deepEqual(taskOverlaps(['freespace.write'], 'RELATIONS_MANAGER', CATALOG).map(o => o.owner), ['FREE_SPACE_MANAGER'], 'owned by another role');
  assert.deepEqual(taskOverlaps(['programs.write'], null, CATALOG).some(o => (ADMIN_OWNERS as readonly string[]).includes(o.owner)), false, 'admin never reported as owner');
});

test('P88 لا دور بلا مهام: الدور الفعّال بلا مهام يُحسب، والملغى لا يُحسب', () => {
  assert.equal(checkRoleTasks([]).ok, false);
  assert.equal(checkRoleTasks(['*']).ok, false, 'wildcard alone is not a task');
  assert.equal(checkRoleTasks(['x.read']).ok, true);
  assert.equal(roleWithoutTasks(custom('EMPTY_ROLE', [])), true);
  assert.equal(roleWithoutTasks(custom('OFF_ROLE', [], false)), false, 'inactive excluded');
  assert.equal(roleWithoutTasks(SYSTEM_ROLES.find(r => r.code === 'PARTICIPANT')!), false, 'system roles excluded');
  assert.deepEqual(rolesWithoutTasks([...CATALOG, custom('EMPTY_ROLE', [])]), ['EMPTY_ROLE']);
});

test('P88 ما يؤول إلى مدير النظام: مهام الدور الملغى تصبح لمدير النظام، ومهام الفعّال لصاحبه', () => {
  const live = [...CATALOG, custom('OLD_ROLE', ['old.task'], false), custom('NEW_ROLE', ['new.task'])];
  const owners = taskOwners(live);
  assert.deepEqual(owners.find(o => o.task === 'old.task'), { task: 'old.task', role: 'OLD_ROLE', owner: [...ADMIN_OWNERS], reverted: true });
  assert.deepEqual(owners.find(o => o.task === 'new.task'), { task: 'new.task', role: 'NEW_ROLE', owner: ['NEW_ROLE'], reverted: false });
  assert.equal(owners.some(o => o.task === 'partnerships.pipeline' && o.owner[0] === 'PARTNERSHIP_COORDINATOR'), true, 'live role keeps its task');
});

test('P88 الترحيل: الجدول والمشغّلات والمهام والتشخيص موجودة، ولا عمليات تدميرية', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20271208_portal_p88_separation.sql', import.meta.url), 'utf8');
  for (const t of ['portal_role_conflicts', 'portal_roles_task_guard', 'portal_role_grants_separation', 'cancelled_at', 'cancel_reason']) assert.ok(sql.includes(t), t);
  for (const [, tasks] of Object.entries(TASKS_P88)) for (const t of tasks) assert.ok(sql.includes(`'${t}'`), `task ${t}`);
  assert.equal((sql.match(/\(\s*'[A-Z_]+',\s*'[A-Z_]+'\)/g) || []).filter(m => !m.includes('PLATFORM_ADMIN')).length, 10, '10 conflict pairs seeded (excluding the owner tuple)');
  assert.ok(sql.includes('on conflict (role_a, role_b) do nothing'), 'idempotent seed');
  assert.equal((sql.match(/union all/g) || []).length, 5, 'one diagnostic union (6 checks)');
  assert.ok(!/drop\s+table|truncate|delete\s+from/i.test(sql), 'no destructive statements');
  assert.ok(sql.includes('revoke insert, update, delete on public.portal_role_conflicts'), 'clients cannot write conflicts');
});

test('P88 فصل الأدوار النظامية: لا صلاحية يملكها دوران (عدا مدير النظام والأساسيات)', () => {
  const owners = new Map<string, string[]>();
  for (const r of CATALOG) {
    if (!r.active || r.code === 'ADMIN') continue;
    for (const p of new Set(r.permissions)) if (!(BASELINE_PERMS as readonly string[]).includes(p)) owners.set(p, [...(owners.get(p) || []), r.code]);
  }
  const shared = [...owners.entries()].filter(([, o]) => o.length > 1);
  assert.deepEqual(shared, [], 'no permission shared between two roles');
});

test('P88 الأساسيات: me وdirectory.self متاحة لكل حساب، ولا تُسنَد لأي دور نظامي', () => {
  for (const c of ['PARTICIPANT', 'TRAINEE', 'STUDENT', 'TRAINER', 'EXPERT', 'CONSULTANT']) {
    const r = SYSTEM_ROLES.find(x => x.code === c)!;
    assert.ok(!r.permissions.includes('me') && !r.permissions.includes('directory.self'), `${c} holds no baseline key`);
  }
  assert.equal(hasPermission([], 'me', CATALOG), true, 'baseline for any account');
  assert.equal(hasPermission([], 'directory.self', CATALOG), true, 'baseline for any account');
  assert.equal(hasPermission(['LEADERSHIP'], 'reports.read', CATALOG), true);
  assert.equal(hasPermission(['EXEC_PROGRAMS'], 'reports.read', CATALOG), false, 'supervisors lose reports.read');
});

test('P88 تعيين مهام الإدارة: التسجيل والمواقع للمشرف الإداري، والحضور للمدرّب، والبرامج والجلسات للمشرف العام', () => {
  const perms = (c: string) => SYSTEM_ROLES.find(x => x.code === c)!.permissions;
  assert.deepEqual(perms('EXEC_PROGRAMS').sort(), ['programs.write', 'sessions.write']);
  assert.ok(perms('ADMIN_SUPERVISOR').includes('enrollments.write') && perms('ADMIN_SUPERVISOR').includes('placements.write'));
  assert.ok(!perms('ADMIN_SUPERVISOR').includes('attendance.write') && perms('TRAINER').includes('attendance.write'));
  assert.ok(!perms('EXEC_DIPLOMAS').includes('programs.write') && !perms('EXEC_ARABIC').includes('sessions.write'));
});

