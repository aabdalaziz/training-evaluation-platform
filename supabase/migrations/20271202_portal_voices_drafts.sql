-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
-- P85 (تابع): حالة «مسودة» للآراء. ترحيل إضافي فوق 20271201 (المطبّق على الإنتاج). لا يعدّل الترحيل السابق.
-- يُطبَّق يدويًا من لوحة Supabase بعد المراجعة.

-- 1) توسيع قيد الحالة ليشمل مسودة
alter table public.portal_voices drop constraint if exists portal_voices_status_check;
alter table public.portal_voices add constraint portal_voices_status_check
  check (status in ('draft', 'pending', 'approved', 'rejected'));

-- 2) الكاتب يُدرج مسودة أو رأياً قيد المراجعة فقط، لا معتمداً
drop policy if exists portal_voices_owner_insert on public.portal_voices;
create policy portal_voices_owner_insert on public.portal_voices
  for insert to authenticated
  with check (auth.uid() = user_id and status in ('draft', 'pending') and reviewed_by is null and reviewed_at is null);

-- 3) المسودة خاصة بكاتبها: قراءتها عبر سياسة owner_read القائمة (auth.uid() = user_id)، ولا تُعرض للطاقم في queue=all

-- 4) لا وصول مباشر لدور anon (مكرر للتوثيق)
revoke all on public.portal_voices from anon;
