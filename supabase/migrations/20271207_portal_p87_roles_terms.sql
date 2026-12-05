-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P87 — أدوار الشراكات والعلاقات والتسويق والاعتماد والمساحة الحرة + مدّة لكل دور + اعتذار الانتهاء
--  · portal_roles.term_days: المدة الافتراضية للدور (يوم). null = بلا انتهاء افتراضي (الأدوار النظامية تبقى كما هي).
--  · portal_role_invites.grant_expires_at: تاريخ انتهاء الدور للشخص المدعوّ (يُنسخ إلى المنحة عند القبول).
--  · portal_role_grants.end_notice_seen_at: متى رأى صاحبها اعتذار الانتهاء (null = لم يُعرض بعد).
--  · الأدوار الخمسة: مخصّصة (is_system=false)، بلا صلاحيات بعد، وبلا جسر إلى ENUM القديم — تُمنح صلاحياتها في خطوة لاحقة.
--  · تنفيذ idempotent: آمن إعادة التشغيل. RLS موجودة على الجداول الثلاثة من P42 ولا تحتاج سياسات جديدة.

alter table public.portal_roles add column if not exists term_days int;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'portal_roles_term_days_chk') then
    alter table public.portal_roles add constraint portal_roles_term_days_chk check (term_days is null or term_days between 1 and 1095);
  end if;
end $$;

alter table public.portal_role_grants add column if not exists end_notice_seen_at timestamptz;
alter table public.portal_role_invites add column if not exists grant_expires_at timestamptz;

-- الأدوار الخمسة (مخصّصة، بلا صلاحيات، بلا جسر). الصلاحيات تُضاف لاحقًا من /admin/roles أو بتحديث مُعلَن.
insert into public.portal_roles (code, name_ar, name_en, scope, landing, permissions, is_staff, legacy_role, is_system, active, sort, term_days) values
  ('PARTNERSHIP_COORDINATOR',         'منسق الشراكات',          'Partnerships coordinator',        'platform', '/me', '{}', false, null, false, true, 100, 365),
  ('RELATIONS_MANAGER',               'مدير العلاقات',           'Relations manager',               'platform', '/me', '{}', false, null, false, true, 101, 365),
  ('DIGITAL_MARKETING_MANAGER',       'مدير التسويق الإلكتروني', 'E-marketing manager',             'platform', '/me', '{}', false, null, false, true, 102, 365),
  ('ACCREDITATION_PUBLISHING_MANAGER','مدير الاعتماد والنشر',    'Accreditation & publishing manager','platform', '/me', '{}', false, null, false, true, 103, 365),
  ('FREE_SPACE_MANAGER',              'مدير المساحة الحرة',      'Free space manager',              'platform', '/me', '{}', false, null, false, true, 104, 365)
on conflict (code) do nothing;

-- المدة الافتراضية للأدوار الجديدة إن كانت فارغة (لا تمسّ ما عُدِّل يدويًا)
update public.portal_roles set term_days = 365
 where code in ('PARTNERSHIP_COORDINATOR','RELATIONS_MANAGER','DIGITAL_MARKETING_MANAGER','ACCREDITATION_PUBLISHING_MANAGER','FREE_SPACE_MANAGER')
   and term_days is null and is_system = false;

-- الانتهاءات الأقدم من نافذة الإشعار (60 يومًا) لا تُعرض اعتذاراتها بأثر رجعي.
-- من انتهت منحته خلال 60 يومًا الأخيرة يرى الاعتذار مرة واحدة (قرار المستخدم).
update public.portal_role_grants set end_notice_seen_at = now()
 where end_notice_seen_at is null
   and coalesce(revoked_at, expires_at) is not null
   and coalesce(revoked_at, expires_at) < now() - interval '60 days';

create index if not exists portal_role_grants_notice_idx on public.portal_role_grants (lower(email)) where end_notice_seen_at is null;

-- تشخيص: المتوقع new_roles=5 · term_cols=3 · roles_with_power=0 · ended_older_unseen=0 · constraint=1
select 'new_roles' as check_name,
       (select count(*) from public.portal_roles where code in ('PARTNERSHIP_COORDINATOR','RELATIONS_MANAGER','DIGITAL_MARKETING_MANAGER','ACCREDITATION_PUBLISHING_MANAGER','FREE_SPACE_MANAGER') and is_system = false)::int as value,
       5 as expected
union all
select 'term_cols',
       (select count(*) from information_schema.columns where table_schema = 'public' and ((table_name = 'portal_roles' and column_name = 'term_days') or (table_name = 'portal_role_grants' and column_name = 'end_notice_seen_at') or (table_name = 'portal_role_invites' and column_name = 'grant_expires_at')))::int,
       3
union all
select 'roles_with_power',
       (select count(*) from public.portal_roles where code in ('PARTNERSHIP_COORDINATOR','RELATIONS_MANAGER','DIGITAL_MARKETING_MANAGER','ACCREDITATION_PUBLISHING_MANAGER','FREE_SPACE_MANAGER') and (is_staff or legacy_role is not null or cardinality(permissions) > 0))::int,
       0
union all
select 'ended_older_unseen',
       (select count(*) from public.portal_role_grants where end_notice_seen_at is null and coalesce(revoked_at, expires_at) < now() - interval '60 days')::int,
       0
union all
select 'constraint',
       (select count(*) from pg_constraint where conname = 'portal_roles_term_days_chk')::int,
       1;
