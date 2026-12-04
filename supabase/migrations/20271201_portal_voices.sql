-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P85 «أصوات عن أَثَر» — آراء المستخدمين عن التجربة. لا تُعرض عامّاً إلا بعد موافقة الكاتب واعتماد الطاقم.
-- يُطبَّق يدويًا من لوحة Supabase بعد المراجعة. لا تغيير على الجداول القائمة.

create table if not exists public.portal_voices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('learner','trainer','organization','practitioner','other')),
  about text not null check (about in ('athar','program','trainer','platform','other')),
  body text not null check (char_length(body) between 20 and 1500),
  consent_name boolean not null default false,
  display_name text check (display_name is null or char_length(display_name) <= 40),
  consent_publish boolean not null default false,
  media_id uuid,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 200),
  created_at timestamptz not null default now(),
  -- لا اعتماد دون موافقة الكاتب على النشر، ولا اعتماد دون مراجع بشري
  constraint portal_voices_approved_needs_consent
    check (status <> 'approved' or (consent_publish = true and reviewed_by is not null and reviewed_at is not null)),
  -- الاسم يظهر فقط بموافقة الكاتب
  constraint portal_voices_name_needs_consent
    check (consent_name = true or display_name is null)
);

create index if not exists portal_voices_status_idx on public.portal_voices (status, created_at desc);
create index if not exists portal_voices_user_day_idx on public.portal_voices (user_id, created_at desc);

alter table public.portal_voices enable row level security;

-- لا وصول مباشر لدور anon إطلاقاً. العرض العام يمرّ عبر الواجهة البرمجية بمفتاح الخدمة.
revoke all on public.portal_voices from anon;

-- الكاتب يرى رأيه ويضيف رأيه فقط. لا قراءة عامة مباشرة: العرض العام يمرّ عبر /api/voices (يحجب المعرّف والبريد).
drop policy if exists portal_voices_owner_read on public.portal_voices;
create policy portal_voices_owner_read on public.portal_voices
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists portal_voices_owner_insert on public.portal_voices;
create policy portal_voices_owner_insert on public.portal_voices
  for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending' and reviewed_by is null and reviewed_at is null);

-- الطاقم يقرأ الكل. التعديل (الاعتماد/الرفض) يتم عبر مفتاح الخدمة في الواجهة البرمجية بعد التحقق من الدور.
drop policy if exists portal_voices_staff_read on public.portal_voices;
create policy portal_voices_staff_read on public.portal_voices
  for select to authenticated using (public.portal_is_staff());

comment on table public.portal_voices is 'P85: آراء عن أَثَر. الاعتماد بشري، والعرض العام بعد K=5 فقط.';
