-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P86-د — «ركن درس 2 دقيقة»: نوع `lesson` داخل جدول المساحة الحرة.
-- · يضيف حقلي الهدف والخطوة العملية، ويجعل المصدر اختيارياً عند حقوق «محتوانا» فقط.
-- · لا يغيّر أي صف قائم، ولا يمسّ RLS (لا قراءة ولا كتابة مباشرة لـ anon أو authenticated).
-- · الترحيل idempotent. لا يُشغَّل على الإنتاج إلا بإذن صريح بعد نشر الكود.

alter table public.free_content_items drop constraint if exists free_content_items_kind_check;
alter table public.free_content_items add constraint free_content_items_kind_check check (kind in ('article','lesson'));

alter table public.free_content_items add column if not exists goal_ar text;
alter table public.free_content_items add column if not exists practice_ar text;

alter table public.free_content_items drop constraint if exists free_content_items_goal_ar_check;
alter table public.free_content_items add constraint free_content_items_goal_ar_check check (goal_ar is null or char_length(goal_ar) between 10 and 140);
alter table public.free_content_items drop constraint if exists free_content_items_practice_ar_check;
alter table public.free_content_items add constraint free_content_items_practice_ar_check check (practice_ar is null or char_length(practice_ar) between 10 and 200);

-- المصدر يصبح اختيارياً؛ قيد الطول القائم يبقى (null يمرّ من CHECK تلقائياً)
alter table public.free_content_items alter column source_ar drop not null;

-- الدرس يحتاج هدفاً وخطوة عملية، والمصدر إلزامي إن لم تكن الحقوق «محتوانا»
alter table public.free_content_items drop constraint if exists free_lesson_fields_guard;
alter table public.free_content_items add constraint free_lesson_fields_guard check (kind <> 'lesson' or (goal_ar is not null and practice_ar is not null));
alter table public.free_content_items drop constraint if exists free_lesson_source_guard;
alter table public.free_content_items add constraint free_lesson_source_guard check (kind <> 'lesson' or rights = 'ours' or source_ar is not null);

-- تشخيص: المتوقع kinds_ok=1 · goal_col=1 · practice_col=1 · guards=2 · source_nullable=1
select
  (select count(*) from pg_constraint where conname = 'free_content_items_kind_check' and pg_get_constraintdef(oid) like '%lesson%')::int as kinds_ok,
  (select count(*) from information_schema.columns where table_schema='public' and table_name='free_content_items' and column_name='goal_ar')::int as goal_col,
  (select count(*) from information_schema.columns where table_schema='public' and table_name='free_content_items' and column_name='practice_ar')::int as practice_col,
  (select count(*) from pg_constraint where conname in ('free_lesson_fields_guard','free_lesson_source_guard'))::int as guards,
  (select count(*) from information_schema.columns where table_schema='public' and table_name='free_content_items' and column_name='source_ar' and is_nullable='YES')::int as source_nullable;
