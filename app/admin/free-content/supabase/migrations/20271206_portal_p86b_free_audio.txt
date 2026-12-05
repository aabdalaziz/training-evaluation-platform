-- P86-ب (تكملة): القراءة الصوتية لمقال الأسبوع (صوت المتصفح المدمج).
-- لا ملفات ولا تخزين. الاعتماد يعني أن مراجعاً استمع إلى القراءة وأقرّها.
-- idempotent: آمن للتشغيل أكثر من مرة.

alter table public.free_content_items
  add column if not exists audio_ar_status text not null default 'none' check (audio_ar_status in ('none','approved')),
  add column if not exists audio_ar_reviewer_id uuid references auth.users(id) on delete set null,
  add column if not exists audio_en_status text not null default 'none' check (audio_en_status in ('none','approved')),
  add column if not exists audio_en_reviewer_id uuid references auth.users(id) on delete set null,
  add column if not exists audio_fr_status text not null default 'none' check (audio_fr_status in ('none','approved')),
  add column if not exists audio_fr_reviewer_id uuid references auth.users(id) on delete set null;

alter table public.free_content_items drop constraint if exists free_content_audio_ar_guard;
alter table public.free_content_items add constraint free_content_audio_ar_guard
  check (audio_ar_status <> 'approved' or audio_ar_reviewer_id is not null);
alter table public.free_content_items drop constraint if exists free_content_audio_en_guard;
alter table public.free_content_items add constraint free_content_audio_en_guard
  check (audio_en_status <> 'approved' or audio_en_reviewer_id is not null);
alter table public.free_content_items drop constraint if exists free_content_audio_fr_guard;
alter table public.free_content_items add constraint free_content_audio_fr_guard
  check (audio_fr_status <> 'approved' or audio_fr_reviewer_id is not null);

-- التشخيص: الأعمدة 6 · القيود 3 · المعتمد بلا مراجع = 0
select 'audio_columns' as check_name, count(*)::text as value
  from information_schema.columns where table_schema = 'public' and table_name = 'free_content_items' and column_name like 'audio_%'
union all select 'audio_guards', (select count(*)::text from pg_constraint where conname in ('free_content_audio_ar_guard','free_content_audio_en_guard','free_content_audio_fr_guard'))
union all select 'approved_without_reviewer', (select count(*)::text from public.free_content_items where (audio_ar_status='approved' and audio_ar_reviewer_id is null) or (audio_en_status='approved' and audio_en_reviewer_id is null) or (audio_fr_status='approved' and audio_fr_reviewer_id is null));
