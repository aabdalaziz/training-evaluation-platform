-- © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved.
-- تنظيف بيانات الاختبار فقط: تحذف الصفوف التي نصّها يبدأ بالعلامة [اختبار P85].
-- شغّل الاستعلام الأول لترى عدد الصفوف، ثم الثاني لتحذفها.

select count(*) as test_rows from public.portal_voices where body like '[اختبار P85]%';

-- delete from public.portal_voices where body like '[اختبار P85]%';
