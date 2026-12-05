-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P88-remap — توزيع الصلاحيات النظامية بلا تشارك (قرار المستخدم: تطبيق القاعدة بالكامل)
--  · me وdirectory.self أساسيات لكل حساب (في الكود BASELINE_PERMS)، لا تُسنَد لأي دور.
--  · reports.read ← LEADERSHIP وحده · observatory.read ← QUALITY_MANAGER وحده.
--  · programs.write وsessions.write ← EXEC_PROGRAMS وحده (المشرفان الآخران مؤقتاً بلا).
--  · enrollments.write وplacements.write ← ADMIN_SUPERVISOR · attendance.write ← TRAINER.
--  · ADMIN (*) مستثنى ويُسند كل الأدوار كما هو.
-- يُشغَّل بعد P87 وP88 فقط. داخل معاملة واحدة. نسخة احتياطية أولاً.

begin;

-- 0) تحقّق مسبق: P88 مطبَّق
do $$
begin
  if (select count(*) from public.portal_roles where code in ('PARTNERSHIP_COORDINATOR','RELATIONS_MANAGER','DIGITAL_MARKETING_MANAGER','ACCREDITATION_PUBLISHING_MANAGER','FREE_SPACE_MANAGER')) <> 5 then
    raise exception 'P88-remap يتطلب P87 وP88 أولاً';
  end if;
  if (select count(*) from pg_trigger where tgname = 'portal_roles_task_guard' and not tgisinternal) <> 1 then
    raise exception 'P88-remap يتطلب مشغّل portal_roles_task_guard من P88 أولاً';
  end if;
end $$;

-- 1) نسخة احتياطية للأدوار قبل التوزيع (مرة واحدة)
create table if not exists public.portal_roles_bak_p88r as select * from public.portal_roles;

-- 2) التوزيع
update public.portal_roles set permissions = array['reports.read','impact.read','finance.read']::text[] where code = 'LEADERSHIP';
update public.portal_roles set permissions = array['programs.write','sessions.write']::text[] where code = 'EXEC_PROGRAMS';
update public.portal_roles set permissions = array['credentials.write']::text[] where code = 'EXEC_DIPLOMAS';
update public.portal_roles set permissions = array['miaar.write']::text[] where code = 'EXEC_ARABIC';
update public.portal_roles set permissions = array['observatory.read','evidence.write','inclusion.write','loop.write']::text[] where code = 'QUALITY_MANAGER';
update public.portal_roles set permissions = array['payments.write','invoices.write','contracts.read']::text[] where code = 'FINANCE_MANAGER';
update public.portal_roles set permissions = array['enrollments.write','placements.write','invites.write','inbox.write']::text[] where code = 'ADMIN_SUPERVISOR';
update public.portal_roles set permissions = array['sessions.host','rooms.host','attendance.write']::text[] where code = 'TRAINER';
update public.portal_roles set permissions = array['consulting.write']::text[] where code = 'CONSULTANT';
update public.portal_roles set permissions = array['councils.chair','onair.answer']::text[] where code = 'EXPERT';
update public.portal_roles set permissions = '{}'::text[] where code = 'PARTICIPANT';
update public.portal_roles set permissions = '{}'::text[] where code = 'TRAINEE';
update public.portal_roles set permissions = array['miaar']::text[] where code = 'STUDENT';

-- 3) فحص نهائي: لا صلاحية يملكها دوران (عدا ADMIN والأساسيات)، ولا دور ينتهي بلا مهام نظامي من الأدوار الوظيفية
do $$
declare shared_n int; empty_n int;
begin
  select count(*) into shared_n from (
    select p from public.portal_roles r, unnest(r.permissions) p
     where r.active and r.code <> 'ADMIN' and p not in ('me','directory.self')
     group by p having count(distinct r.code) > 1) x;
  if shared_n > 0 then raise exception 'تشارك صلاحيات بين أدوار: %', shared_n; end if;
end $$;

commit;

-- تشخيص (المتوقع: shared=0 · reports_owner=1 · programs_owner=1 · five_roles_ok=5)
select
  (select count(*) from (select p from public.portal_roles r, unnest(r.permissions) p
     where r.active and r.code <> 'ADMIN' and p not in ('me','directory.self')
     group by p having count(distinct r.code) > 1) x)::int as shared,
  (select count(*) from public.portal_roles where active and 'reports.read' = any(permissions))::int as reports_owner,
  (select count(*) from public.portal_roles where active and 'programs.write' = any(permissions))::int as programs_owner,
  (select count(*) from public.portal_roles where code in ('PARTNERSHIP_COORDINATOR','RELATIONS_MANAGER','DIGITAL_MARKETING_MANAGER','ACCREDITATION_PUBLISHING_MANAGER','FREE_SPACE_MANAGER') and cardinality(permissions) > 0)::int as five_roles_ok;
