-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P88-domain — توزيع مجالي بملكية حصرية (قرار المستخدم: الخيار أ)
-- ⚠️ الترتيب إلزامي: 1) رفع كود الغرف (lib/portal/rooms.ts) وإعادة النشر أولاً. 2) ثم هذا الترحيل.
--    تشغيله قبل نشر الكود يُخفي الغرف عن أصحابها لأن الكود القديم يطلب المفاتيح القديمة.
-- يحتاج موافقة صريحة قبل التشغيل. داخل معاملة واحدة. نسخة احتياطية أولاً.
begin;

-- 0) تحقّق مسبق: P88-remap مطبَّق (قاعدة التوزيع الأول) وإلا يُوقَف
do $$
begin
  if (select count(*) from public.portal_roles where code in ('PARTNERSHIP_COORDINATOR','RELATIONS_MANAGER','DIGITAL_MARKETING_MANAGER','ACCREDITATION_PUBLISHING_MANAGER','FREE_SPACE_MANAGER')) <> 5 then
    raise exception 'يتطلب P87 وP88 أولاً';
  end if;
end $$;

-- 1) نسخة احتياطية جديدة قبل هذا التوزيع
create table if not exists public.portal_roles_bak_p88d as select * from public.portal_roles;

-- 2) التوزيع المجالي
update public.portal_roles set permissions = array['reports.read','impact.read','finance.read']::text[] where code = 'LEADERSHIP';
update public.portal_roles set permissions = array['programs.write','sessions.write']::text[] where code = 'EXEC_PROGRAMS';
update public.portal_roles set permissions = array['diplomas.programs.write','credentials.write']::text[] where code = 'EXEC_DIPLOMAS';
update public.portal_roles set permissions = array['arabic.programs.write','miaar.write']::text[] where code = 'EXEC_ARABIC';
update public.portal_roles set permissions = array['observatory.read','evidence.write','inclusion.write','loop.write']::text[] where code = 'QUALITY_MANAGER';
update public.portal_roles set permissions = array['payments.write','invoices.write','contracts.read']::text[] where code = 'FINANCE_MANAGER';
update public.portal_roles set permissions = array['enrollments.write','placements.write','invites.write','inbox.write']::text[] where code = 'ADMIN_SUPERVISOR';
update public.portal_roles set permissions = array['sessions.host','rooms.host','attendance.write']::text[] where code = 'TRAINER';
update public.portal_roles set permissions = array['consulting.write']::text[] where code = 'CONSULTANT';
update public.portal_roles set permissions = array['councils.chair','onair.answer']::text[] where code = 'EXPERT';
update public.portal_roles set permissions = '{}'::text[] where code = 'PARTICIPANT';
update public.portal_roles set permissions = '{}'::text[] where code = 'TRAINEE';
update public.portal_roles set permissions = array['miaar']::text[] where code = 'STUDENT';

-- 3) فحص داخلي: لا مفتاح مملوك لدورين (عدا ADMIN والأساسيات)
do $$
declare shared_n int;
begin
  select count(*) into shared_n from (
    select p from public.portal_roles r, unnest(r.permissions) p
     where r.active and r.code <> 'ADMIN' and p not in ('me','directory.self')
     group by p having count(distinct r.code) > 1) x;
  if shared_n > 0 then raise exception 'تشارك صلاحيات بين أدوار: %', shared_n; end if;
end $$;

commit;

-- تشخيص: المتوقع shared=0 · diplomas_owner=1 · arabic_owner=1 · programs_owner=1
select
  (select count(*) from (select p from public.portal_roles r, unnest(r.permissions) p
     where r.active and r.code <> 'ADMIN' and p not in ('me','directory.self')
     group by p having count(distinct r.code) > 1) x)::int as shared,
  (select count(*) from public.portal_roles where active and 'diplomas.programs.write' = any(permissions))::int as diplomas_owner,
  (select count(*) from public.portal_roles where active and 'arabic.programs.write' = any(permissions))::int as arabic_owner,
  (select count(*) from public.portal_roles where active and 'programs.write' = any(permissions))::int as programs_owner;
