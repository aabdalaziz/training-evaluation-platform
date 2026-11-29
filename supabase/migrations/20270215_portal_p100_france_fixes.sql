-- P100 (بعد أول تجربة حقيقية — مجموعة فرنسا 29/11): آمن للتكرار.
--  A1) إذن إعادة تلقائي بعد إنهاء مبكّر: kind = 'auto_early' في test_retake_approvals
--  A6) شعب البرنامج للضيف تأتي من /api/evaluation-links?rooms= (مفتاح الخادم) — لا تغيير في RLS هنا
alter table public.test_retake_approvals drop constraint if exists test_retake_approvals_kind_chk;
alter table public.test_retake_approvals add constraint test_retake_approvals_kind_chk check (kind in ('staff','group','program_end','auto_early'));
create index if not exists test_retake_approvals_auto_idx on public.test_retake_approvals (lower(email)) where kind = 'auto_early';

-- A1 (تصحيح الحالي): نتيجتا فرنسا 0% بإجابة واحدة وبثماني إجابات تُوسمان «غير صالح» إن لم تكونا موسومتين
update public.placement_reports r set integrity_status = 'invalid', integrity_note = coalesce(integrity_note, 'إنهاء مبكّر (أُسند يدويًا بعد P100-A1)'), integrity_by = coalesce(integrity_by, 'system:P100-A1'), integrity_at = coalesce(integrity_at, now())
 where r.invite_id = (select id from public.placement_invites where code = 'XZ89FDXX')
   and (r.integrity_status is null or r.integrity_status = 'pending')
   and coalesce((r.report->>'النسبة_العامة')::numeric, 0) = 0
   and coalesce((select sum((v->>'answered')::int) from jsonb_each(coalesce(r.report->'احصائيات', '{}'::jsonb)) as e(k, v)), 0) < 8;

select 'P100 ok' as status, count(*) filter (where kind = 'auto_early') as auto_grants from public.test_retake_approvals;
