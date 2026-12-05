-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P86-أ — «استبانة نهاية الخدمة»: الدعوات والإجابات والجداول فقط (لا بيانات تجريبية، لا نشر تلقائي).
-- · service_survey_invites   دعوة لكل مستفيد لكل خدمة/مرجع · الرمز مُجزّأ (SHA-256) ولا يُخزَّن نصّه
-- · service_survey_responses إجابة واحدة لكل دعوة (السبعة أسئلة)
-- الوصول: لا قراءة ولا كتابة لـ anon أو authenticated؛ كل شيء يمرّ عبر /api/service-survey بمفتاح الخدمة.
-- idempotent: آمن للتشغيل أكثر من مرة.

create table if not exists public.service_survey_invites (
  id           uuid primary key default gen_random_uuid(),
  token_hash   text not null unique,
  service      text not null check (service in ('miaar','iqra','program','diploma','payment','consulting','portal')),
  ref_id       text not null default '',
  user_id      uuid references auth.users(id) on delete cascade,
  email        text,
  lang         text not null default 'ar' check (lang in ('ar','en','fr','ur','id','tr')),
  created_by   uuid references auth.users(id) on delete set null,
  expires_at   timestamptz not null,
  answered_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists service_survey_invites_service_idx on public.service_survey_invites (service, created_at desc);
create index if not exists service_survey_invites_user_idx on public.service_survey_invites (user_id);

create table if not exists public.service_survey_responses (
  id          uuid primary key default gen_random_uuid(),
  invite_id   uuid not null unique references public.service_survey_invites(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete cascade,   -- الربط الداخلي بالحساب (يُنسخ من الدعوة)
  service     text not null check (service in ('miaar','iqra','program','diploma','payment','consulting','portal')),
  lang        text not null check (lang in ('ar','en','fr','ur','id','tr')),
  q1          smallint not null check (q1 between 1 and 5),
  q2          text not null check (q2 in ('yes','partly','no')),
  q3          smallint not null check (q3 between 1 and 5),
  q4          smallint not null check (q4 between 1 and 5),
  q5          smallint not null check (q5 between 1 and 5),
  q6          smallint not null check (q6 between 0 and 10),
  q7          text not null check (q7 in ('content','organization','communication','platform','value','other')),
  q7_note     text check (q7_note is null or char_length(q7_note) <= 300),
  created_at  timestamptz not null default now()
);
create index if not exists service_survey_responses_user_idx on public.service_survey_responses (user_id);
create index if not exists service_survey_responses_service_idx on public.service_survey_responses (service, created_at desc);

alter table public.service_survey_invites enable row level security;
alter table public.service_survey_responses enable row level security;
revoke all on public.service_survey_invites from anon, authenticated;
revoke all on public.service_survey_responses from anon, authenticated;

-- التشخيص: يجب أن تكون النتائج: 2 جدولين · RLS مفعّل على الاثنين · الصفوف 0 و0 قبل أول دعوة.
select 'tables' as check_name, count(*)::text as value
  from information_schema.tables
 where table_schema = 'public' and table_name in ('service_survey_invites','service_survey_responses')
union all select 'rls_invites', (select relrowsecurity::text from pg_class where oid = 'public.service_survey_invites'::regclass)
union all select 'rls_responses', (select relrowsecurity::text from pg_class where oid = 'public.service_survey_responses'::regclass)
union all select 'invites_rows', (select count(*)::text from public.service_survey_invites)
union all select 'responses_rows', (select count(*)::text from public.service_survey_responses);
