-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved.
-- P85 «أصوات عن أَثَر» — فحوص بعد الترحيل. الجزء (أ) للقراءة فقط. الجزء (ب) يتراجع تلقائياً ولا يترك أثراً.

-- ===== (أ) قراءة فقط =====
-- A1: الجدول موجود (متوقع: portal_voices)
select to_regclass('public.portal_voices') as table_name;

-- A2: RLS مفعّل (متوقع: true)
select relrowsecurity as rls_enabled from pg_class where oid = 'public.portal_voices'::regclass;

-- A3: السياسات الثلاث بالضبط (متوقع: owner_read، owner_insert، staff_read)
select policyname, cmd from pg_policies where tablename = 'portal_voices' order by policyname;

-- A4: دالة الطاقم موجودة (متوقع: ليست فارغة)
select to_regprocedure('public.portal_is_staff()') as staff_fn;

-- A5: القيدان الحرجان موجودان (متوقع: صفان)
select conname from pg_constraint
where conrelid = 'public.portal_voices'::regclass
  and conname in ('portal_voices_approved_needs_consent', 'portal_voices_name_needs_consent');

-- A7: لا صلاحيات لدور anon (متوقع: صفر صفوف)
select count(*) as anon_grants
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'portal_voices' and grantee = 'anon';

-- A6: حالة البيانات الآن (متوقع قبل أي اختبار: كل الأعداد 0)
select count(*) as total,
       count(*) filter (where status = 'pending')  as pending,
       count(*) filter (where status = 'approved' and consent_publish) as public_approved,
       count(*) filter (where status = 'rejected') as rejected
from public.portal_voices;

-- ===== (ب) اختبار القيود: يتراجع تلقائياً =====
-- B1: يجب أن يُرفض اعتماد رأي دون موافقة الكاتب على النشر (متوقع: PASS في سجل الرسائل)
do $$
begin
  begin
    insert into public.portal_voices (kind, about, body, status)
    values ('learner', 'athar', '[اختبار P85] نص اختبار للتحقق من القيود الداخلية فقط.', 'approved');
    raise exception 'FAIL: a row was approved without consent';
  exception when check_violation then
    raise notice 'PASS: approval without consent was blocked';
  end;
end $$;

-- B2: يجب أن يُرفض ظهور اسم دون موافقة على الاسم (متوقع: PASS)
do $$
begin
  begin
    insert into public.portal_voices (kind, about, body, status, display_name, consent_name)
    values ('learner', 'athar', '[اختبار P85] نص اختبار للتحقق من قيد الاسم فقط.', 'pending', 'اسم تجريبي', false);
    raise exception 'FAIL: a name was stored without consent';
  exception when check_violation then
    raise notice 'PASS: name without consent was blocked';
  end;
end $$;
