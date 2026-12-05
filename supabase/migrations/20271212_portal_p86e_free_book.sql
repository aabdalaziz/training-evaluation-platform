-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P86-هـ — «ملخص الكتاب»: نوع `book` داخل جدول المساحة الحرة.
-- · يضيف حقل book_data (JSON: المؤلف والناشر والسنة ولماذا والأفكار والخلاصة ولمن)
-- · الحقوق والمصدر: المصدر إلزامي لغير «محتوانا»
-- · لا يغيّر أي صف قائم، ولا يمسّ RLS ولا الصلاحيات.
-- · idempotent. لا يُشغَّل على الإنتاج إلا بإذن صريح بعد نشر الكود.

alter table public.free_content_items drop constraint if exists free_content_items_kind_check;
alter table public.free_content_items add constraint free_content_items_kind_check check (kind in ('article','lesson','book'));

alter table public.free_content_items add column if not exists book_data jsonb;

alter table public.free_content_items drop constraint if exists free_book_data_guard;
alter table public.free_content_items add constraint free_book_data_guard check (kind <> 'book' or book_data is not null);

alter table public.free_content_items drop constraint if exists free_book_source_guard;
alter table public.free_content_items add constraint free_book_source_guard check (kind <> 'book' or rights = 'ours' or source_ar is not null);

-- تشخيص: المتوقع kinds_ok=1 · book_col=1 · guards=2
select
  (select count(*) from pg_constraint where conname = 'free_content_items_kind_check' and pg_get_constraintdef(oid) like '%book%')::int as kinds_ok,
  (select count(*) from information_schema.columns where table_schema='public' and table_name='free_content_items' and column_name='book_data')::int as book_col,
  (select count(*) from pg_constraint where conname in ('free_book_data_guard','free_book_source_guard'))::int as guards;
