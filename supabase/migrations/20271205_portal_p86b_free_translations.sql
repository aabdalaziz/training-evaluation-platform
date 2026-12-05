-- P86-ب (تكملة): ترجمات مقال الأسبوع إلى en و fr، بمراجعة بشرية مستقلة لكل لغة.
-- · الترجمة المكتوبة تبقى مسودة حتى يعتمدها شخص غير كاتب المقال ولا غير مُترجمها.
-- · لا يُعرض للعامّ إلا النص المعتمد، وإلا يبقى العرض بالعربية.
-- idempotent: آمن للتشغيل أكثر من مرة.

alter table public.free_content_items
  add column if not exists title_en text check (title_en is null or char_length(title_en) between 5 and 120),
  add column if not exists body_en text check (body_en is null or char_length(body_en) between 200 and 8000),
  add column if not exists source_en text check (source_en is null or char_length(source_en) between 3 and 200),
  add column if not exists tr_en_status text not null default 'none' check (tr_en_status in ('none','draft','approved')),
  add column if not exists tr_en_translator_id uuid references auth.users(id) on delete set null,
  add column if not exists tr_en_reviewer_id uuid references auth.users(id) on delete set null,
  add column if not exists title_fr text check (title_fr is null or char_length(title_fr) between 5 and 120),
  add column if not exists body_fr text check (body_fr is null or char_length(body_fr) between 200 and 8000),
  add column if not exists source_fr text check (source_fr is null or char_length(source_fr) between 3 and 200),
  add column if not exists tr_fr_status text not null default 'none' check (tr_fr_status in ('none','draft','approved')),
  add column if not exists tr_fr_translator_id uuid references auth.users(id) on delete set null,
  add column if not exists tr_fr_reviewer_id uuid references auth.users(id) on delete set null;

-- الترجمة المعتمدة لا تكون إلا بنص كامل، ومراجع غير المُترجم وغير الكاتب
alter table public.free_content_items drop constraint if exists free_content_tr_en_guard;
alter table public.free_content_items add constraint free_content_tr_en_guard check (
  tr_en_status <> 'approved' or (
    title_en is not null and body_en is not null and source_en is not null
    and tr_en_reviewer_id is not null
    and tr_en_reviewer_id <> tr_en_translator_id
    and tr_en_reviewer_id is distinct from author_id
  )
);
alter table public.free_content_items drop constraint if exists free_content_tr_fr_guard;
alter table public.free_content_items add constraint free_content_tr_fr_guard check (
  tr_fr_status <> 'approved' or (
    title_fr is not null and body_fr is not null and source_fr is not null
    and tr_fr_reviewer_id is not null
    and tr_fr_reviewer_id <> tr_fr_translator_id
    and tr_fr_reviewer_id is distinct from author_id
  )
);

-- التشخيص: الأعمدة 12 · القيدان موجودان · الصفوف المعتمدة بلا مراجع = 0
select 'tr_columns' as check_name, count(*)::text as value
  from information_schema.columns where table_schema = 'public' and table_name = 'free_content_items'
   and column_name in ('title_en','body_en','source_en','tr_en_status','tr_en_translator_id','tr_en_reviewer_id','title_fr','body_fr','source_fr','tr_fr_status','tr_fr_translator_id','tr_fr_reviewer_id')
union all select 'tr_guards', (select count(*)::text from pg_constraint where conname in ('free_content_tr_en_guard','free_content_tr_fr_guard'))
union all select 'approved_without_reviewer', (select count(*)::text from public.free_content_items where (tr_en_status='approved' and tr_en_reviewer_id is null) or (tr_fr_status='approved' and tr_fr_reviewer_id is null));
