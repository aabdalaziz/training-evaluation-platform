-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P88 — فصل المهام ومنع التداخل (يُشغَّل بعد 20271207)
--  · كل مهمة لها صاحب واحد: لا يجوز لدورين فعّالين أن يملكا المهمة نفسها (trigger على portal_roles).
--  · لا دور مخصّص فعّال بلا مهام (trigger + تحقّق في الكود). الدور الملغى تؤول مهامه إلى مدير النظام (ADMIN) والمالك التقني (PLATFORM_ADMIN).
--  · فصل تام: لا يجتمع شخص واحد على أي زوج من الأدوار الخمسة (جدول portal_role_conflicts، 10 أزواج).
--    trigger على portal_role_grants يرفض أي منحة تتعارض مع منحة فعّالة للبريد نفسه.
--  · تُسنَد المهام إلى الأدوار الخمسة (تطابق TASKS_P88 في الكود). تحذير: لا تُعِد تشغيل 20271207 بعد هذا الترحيل.
--  · idempotent: آمن إعادة التشغيل. RLS مفعّلة على الجدول الجديد.
-- ⚠️ ترتيب إلزامي: شغّل 20271207 (P87) أولاً وتحقّق منه، ثم هذا الملف. وإن كانت مشغّلات P88 موجودة من محاولة سابقة فشلت، شغّل ROLLBACK-P88-PARTIAL.sql أولاً.
-- هذا الملف يعمل داخل معاملة واحدة: إن فشل أي جزء لا يبقى شيء جزئياً.
begin;

-- 0) تحقّق مسبق: الأدوار الخمسة يجب أن تكون موجودة (من P87). وإلا يُوقَف الترحيل قبل أي تغيير.
do $$
begin
  if (select count(*) from public.portal_roles where code in ('PARTNERSHIP_COORDINATOR','RELATIONS_MANAGER','DIGITAL_MARKETING_MANAGER','ACCREDITATION_PUBLISHING_MANAGER','FREE_SPACE_MANAGER')) <> 5 then
    raise exception 'P88 يتطلب P87 (20271207) أولاً: الأدوار الخمسة غير موجودة في portal_roles';
  end if;
end $$;

-- 1) أعمدة الإلغاء
alter table public.portal_roles add column if not exists cancelled_at timestamptz;
alter table public.portal_roles add column if not exists cancel_reason text;

-- 2) مهام الأدوار الخمسة (= صلاحياتها)
update public.portal_roles set permissions = array['partnerships.pipeline','partnerships.agreements','partnerships.handoff'] where code = 'PARTNERSHIP_COORDINATOR' and is_system = false;
update public.portal_roles set permissions = array['relations.contacts','relations.feedback','relations.room_invites'] where code = 'RELATIONS_MANAGER' and is_system = false;
update public.portal_roles set permissions = array['marketing.calendar','marketing.reach','marketing.cards'] where code = 'DIGITAL_MARKETING_MANAGER' and is_system = false;
update public.portal_roles set permissions = array['publishing.approve','publishing.release','publishing.log'] where code = 'ACCREDITATION_PUBLISHING_MANAGER' and is_system = false;
update public.portal_roles set permissions = array['freespace.write','freespace.translate'] where code = 'FREE_SPACE_MANAGER' and is_system = false;

-- 3) جدول الأزواج المتعارضة (قراءة للجميع، كتابة للخادم فقط)
create table if not exists public.portal_role_conflicts (
  role_a     text not null references public.portal_roles(code) on update cascade on delete cascade,
  role_b     text not null references public.portal_roles(code) on update cascade on delete cascade,
  reason     text not null default 'فصل المهام',
  created_at timestamptz not null default now(),
  primary key (role_a, role_b)
);
alter table public.portal_role_conflicts enable row level security;
drop policy if exists portal_role_conflicts_read on public.portal_role_conflicts;
create policy portal_role_conflicts_read on public.portal_role_conflicts for select to authenticated using (true);
revoke insert, update, delete on public.portal_role_conflicts from anon, authenticated;

insert into public.portal_role_conflicts (role_a, role_b) values
    ('PARTNERSHIP_COORDINATOR', 'RELATIONS_MANAGER'),
    ('PARTNERSHIP_COORDINATOR', 'DIGITAL_MARKETING_MANAGER'),
    ('PARTNERSHIP_COORDINATOR', 'ACCREDITATION_PUBLISHING_MANAGER'),
    ('PARTNERSHIP_COORDINATOR', 'FREE_SPACE_MANAGER'),
    ('RELATIONS_MANAGER', 'DIGITAL_MARKETING_MANAGER'),
    ('RELATIONS_MANAGER', 'ACCREDITATION_PUBLISHING_MANAGER'),
    ('RELATIONS_MANAGER', 'FREE_SPACE_MANAGER'),
    ('DIGITAL_MARKETING_MANAGER', 'ACCREDITATION_PUBLISHING_MANAGER'),
    ('DIGITAL_MARKETING_MANAGER', 'FREE_SPACE_MANAGER'),
    ('ACCREDITATION_PUBLISHING_MANAGER', 'FREE_SPACE_MANAGER')
on conflict (role_a, role_b) do nothing;

-- 4) حارس المهام: لا دور فعّال بلا مهام، ولا تداخل مهمة بين صفتين فعّالتين (مدير النظام مستثنى)
create or replace function public.portal_role_tasks_guard() returns trigger language plpgsql set search_path = public as $$
declare other text;
begin
  if new.is_system or not new.active then return new; end if;
  if coalesce(cardinality(new.permissions), 0) = 0 then
    raise exception 'no_tasks: لا دور بلا مهام — حدّد مهمة واحدة على الأقل' using errcode = 'P0001';
  end if;
  select o.code into other from public.portal_roles o
   where o.code <> new.code and o.active and o.code not in ('ADMIN','PLATFORM_ADMIN') and o.permissions && new.permissions
   limit 1;
  if other is not null then
    raise exception 'task_overlap: مهمة تتداخل مع الدور %', other using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists portal_roles_task_guard on public.portal_roles;
create trigger portal_roles_task_guard before insert or update of permissions, active, is_system on public.portal_roles
  for each row execute function public.portal_role_tasks_guard();

-- 5) حارس الفصل: منحة فعّالة لا تتعارض مع منحة فعّالة أخرى للبريد نفسه
create or replace function public.portal_role_grant_separation() returns trigger language plpgsql set search_path = public as $$
declare clash text;
begin
  if new.revoked_at is not null or (new.expires_at is not null and new.expires_at <= now()) then return new; end if;
  select g.role_code into clash from public.portal_role_grants g
   where g.id <> new.id and g.revoked_at is null and (g.expires_at is null or g.expires_at > now())
     and lower(g.email) = lower(new.email) and g.role_code <> new.role_code
     and exists (select 1 from public.portal_role_conflicts c
                  where (c.role_a = g.role_code and c.role_b = new.role_code) or (c.role_a = new.role_code and c.role_b = g.role_code))
   limit 1;
  if clash is not null then
    raise exception 'role_conflict: الدوران % و % لا يجتمعان لشخص واحد (فصل المهام)', clash, new.role_code using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists portal_role_grants_separation on public.portal_role_grants;
create trigger portal_role_grants_separation before insert or update of role_code, email, revoked_at, expires_at on public.portal_role_grants
  for each row execute function public.portal_role_grant_separation();

-- تشخيص: المتوقع tasks=5 · conflicts=10 · overlaps=0 · held_conflicts=0 · triggers=2 · cancel_cols=2
select 'tasks' as check_name,
       (select count(*) from public.portal_roles where is_system = false and code in ('PARTNERSHIP_COORDINATOR','RELATIONS_MANAGER','DIGITAL_MARKETING_MANAGER','ACCREDITATION_PUBLISHING_MANAGER','FREE_SPACE_MANAGER') and cardinality(permissions) > 0)::int as value,
       5 as expected
union all
select 'conflicts',
       (select count(*) from public.portal_role_conflicts)::int,
       10
union all
select 'overlaps',
       (select count(*) from public.portal_roles a join public.portal_roles b on a.code < b.code
         where not a.is_system and not b.is_system and a.active and b.active and a.permissions && b.permissions)::int,
       0
union all
select 'held_conflicts',
       (select count(*) from public.portal_role_grants g1 join public.portal_role_grants g2 on lower(g1.email) = lower(g2.email) and g1.id < g2.id
         join public.portal_role_conflicts c on (c.role_a = g1.role_code and c.role_b = g2.role_code) or (c.role_a = g2.role_code and c.role_b = g1.role_code)
         where g1.revoked_at is null and g2.revoked_at is null and (g1.expires_at is null or g1.expires_at > now()) and (g2.expires_at is null or g2.expires_at > now()))::int,
       0
union all
select 'triggers',
       (select count(*) from pg_trigger where tgname in ('portal_roles_task_guard','portal_role_grants_separation') and not tgisinternal)::int,
       2
union all
select 'cancel_cols',
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'portal_roles' and column_name in ('cancelled_at','cancel_reason'))::int,
       2;

commit;
