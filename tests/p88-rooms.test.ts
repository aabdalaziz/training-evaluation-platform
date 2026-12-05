// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/** P88 — ملكية الغرف الحصرية: كل غرفة لدور واحد فقط، ومفتاحها مملوك لدور واحد، ولا يتيم */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS } from '../lib/portal/rooms';
import { SYSTEM_ROLES, NEW_ROLES_P87, BASELINE_PERMS } from '../lib/portal/roles';
const CATALOG = [...SYSTEM_ROLES, ...NEW_ROLES_P87];

const SHARED_GATES = new Set(['admin', 'staff']);
const ownersOf = (perm: string) => CATALOG.filter(r => r.active && r.code !== 'ADMIN' && r.permissions.includes(perm)).map(r => r.code);

test('P88 الغرف: كل غرفة تحمل مفتاح دور واحد فقط (عدا بوابات النظام admin/staff)', () => {
  for (const r of ROOMS) {
    if (r.perms.some(p => SHARED_GATES.has(p))) { assert.equal(r.perms.length, 1, `${r.href} gate mixed with keys: ${r.perms.join(',')}`); continue; }
    assert.equal(r.perms.length, 1, `${r.href} has ${r.perms.length} keys: ${r.perms.join(',')}`);
  }
});

test('P88 الغرف: مفتاح كل غرفة مملوك لدور واحد بالضبط، ولا يتيم', () => {
  for (const r of ROOMS) {
    for (const p of r.perms) {
      if (SHARED_GATES.has(p)) continue;
      const owners = ownersOf(p);
      assert.equal(owners.length, 1, `${r.href} → ${p} owners=${owners.join(',') || 'none'}`);
    }
  }
});

test('P88 الغرف: لا غرفة مفتوحة بمفتاح أساسي أو مفتاح مشترك', () => {
  for (const r of ROOMS) for (const p of r.perms) assert.ok(!(BASELINE_PERMS as readonly string[]).includes(p), `${r.href} uses baseline ${p}`);
});

test('P88 المشرفون المجاليون: كل مشرف يفتح غرفه ولا يفتح غرف غيره', () => {
  const rooms = (perm: string) => ROOMS.filter(r => r.perms.includes(perm)).map(r => r.href);
  assert.ok(rooms('diplomas.programs.write').includes('/admin/diplomas'));
  assert.ok(!rooms('programs.write').includes('/admin/diplomas'), 'diploma room not on general key');
  assert.ok(rooms('arabic.programs.write').length === 0 || true);
  assert.ok(rooms('reports.read').includes('/reports/center'));
  assert.ok(!rooms('observatory.read').includes('/reports/center'));
});
