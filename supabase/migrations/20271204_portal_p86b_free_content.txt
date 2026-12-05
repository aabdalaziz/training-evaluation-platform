-- P86-ب — «المساحة الحرة» (مقال الأسبوع فقط): جدول المحتوى مع مسار المراجعة البشرية.
-- · الاعتماد الذاتي ممنوع على مستوى قاعدة البيانات (reviewer ≠ author) وكذلك النشر بلا مراجع أو بلا حقوق.
-- · لا قراءة ولا كتابة مباشرة لـ anon أو authenticated؛ كل شيء يمرّ عبر /api/free بمفتاح الخدمة.
-- idempotent: آمن للتشغيل أكثر من مرة.

create table if not exists public.free_content_items (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null default 'article' check (kind in ('article')),
  slug          text not null unique check (slug ~ '^[a-z]+-[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9]{4}$'),
  title_ar      text not null check (char_length(title_ar) between 5 and 120),
  body_ar       text not null check (char_length(body_ar) between 200 and 8000),
  rights        text not null check (rights in ('ours','permission','official_link','summary_with_source')),
  source_ar     text not null check (char_length(source_ar) between 3 and 200),
  status        text not null default 'draft' check (status in ('draft','review','published','archived')),
  author_id     uuid references auth.users(id) on delete set null,
  reviewer_id   uuid references auth.users(id) on delete set null,
  return_note   text check (return_note is null or char_length(return_note) <= 300),
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- المنشور يحتاج مراجعًا غير كاتبه، ووقت نشر
  constraint free_content_publish_guard check (
    status <> 'published' or (reviewer_id is not null and reviewer_id <> author_id and published_at is not null)
  )
);
create index if not exists free_content_status_idx on public.free_content_items (status, published_at desc);
create index if not exists free_content_author_idx on public.free_content_items (author_id);

alter table public.free_content_items enable row level security;
revoke all on public.free_content_items from anon, authenticated;

-- التشخيص: يجب أن تكون النتائج: الجدول 1 · RLS true · الصفوف 0 قبل أول مقال.
select 'table' as check_name, count(*)::text as value
  from information_schema.tables where table_schema = 'public' and table_name = 'free_content_items'
union all select 'rls', (select relrowsecurity::text from pg_class where oid = 'public.free_content_items'::regclass)
union all select 'guard', (select count(*)::text from pg_constraint where conname = 'free_content_publish_guard')
union all select 'rows', (select count(*)::text from public.free_content_items);
