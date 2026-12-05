'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * P87 — اعتذار الانتهاء: عند انتهاء مدة دور أو سحبه يظهر لصاحبه اعتذار مباشرة (مرة واحدة لكل دور).
 *  · يقرأ /api/roles (حقل ended) — لا يعرض إلا لمن انتهى عنه دور لم يرَ اعتذاره بعد.
 *  · يتحقق مرة كل 3 دقائق في الجلسة (sessionStorage) حتى لا يثقل كل صفحة.
 *  · «فهمت» تسجّل الرؤية فقط (end_notice_seen_at) ولا تحذف شيئًا.
 *  · لا يعرض شيئًا لغير المسجّل، ولا يعمل على الخادم (يبدأ فارغًا ثم يُملأ في المتصفح).
 */
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { endNoticeText } from '../../lib/portal/roles';

const CHECK_KEY = 'athar_end_checked_at';
const CHECK_MS = 3 * 60 * 1000;

type Notice = { ids: string[]; role_code: string; name_ar: string; name_en: string; reason: 'expired' | 'revoked'; ended_at: string };
const fmt = (iso: string, lang: 'ar' | 'en') => {
  try { return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'long' }); } catch { return iso.slice(0, 10); }
};

export function RoleEndNotice() {
  const [items, setItems] = useState<Notice[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try { const last = Number(sessionStorage.getItem(CHECK_KEY) || 0); if (Date.now() - last < CHECK_MS) return; } catch { /* ignore */ }
      const { data } = await supabase().auth.getSession();
      const tk = data.session?.access_token; if (!tk) return;
      const j = await fetch('/api/roles', { headers: { Authorization: `Bearer ${tk}` }, cache: 'no-store' }).then(r => r.json()).catch(() => null);
      try { sessionStorage.setItem(CHECK_KEY, String(Date.now())); } catch { /* ignore */ }
      if (j?.success && Array.isArray(j.ended) && j.ended.length) setItems(j.ended as Notice[]);
    })();
  }, []);

  if (!items.length) return null;
  const cur = items[0];
  const ar = endNoticeText({ name_ar: cur.name_ar, name_en: cur.name_en, reason: cur.reason, date_ar: fmt(cur.ended_at, 'ar'), date_en: fmt(cur.ended_at, 'en') });

  async function ack() {
    setBusy(true);
    try {
      const { data } = await supabase().auth.getSession(); const tk = data.session?.access_token;
      if (tk) await fetch('/api/roles', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify({ action: 'ack_end', grant_ids: cur.ids }) });
    } catch { /* الرؤية غير حرجة: يُعاد عرضه في الجلسة التالية إن فشل */ }
    setBusy(false);
    setItems(prev => prev.slice(1));
  }

  return (
    <div className="rn-backdrop" data-testid="role-end-notice">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="rn-card" role="alertdialog" aria-modal="true" aria-labelledby="rn-title" aria-describedby="rn-body">
        <p className="rn-kicker">{cur.reason === 'expired' ? 'انتهت المدة' : 'انتهى الدور'} · {cur.name_ar}</p>
        <h2 id="rn-title">{ar.title_ar}</h2>
        <p id="rn-body" className="rn-ar">{ar.body_ar}</p>
        <p className="rn-en" dir="ltr" lang="en"><b>{ar.title_en}.</b> {ar.body_en}</p>
        <div className="rn-row">
          <button type="button" className="rn-ok" onClick={ack} disabled={busy} data-testid="role-end-ack">{busy ? 'لحظة…' : 'فهمت'}</button>
          {items.length > 1 && <span className="rn-more">+ {items.length - 1} إشعار آخر</span>}
        </div>
      </div>
    </div>
  );
}

const CSS = `
.rn-backdrop{position:fixed;inset:0;z-index:9999;background:rgba(58,31,54,.55);display:flex;align-items:center;justify-content:center;padding:16px}
.rn-card{background:#FFF8F3;color:#3A1F36;border:1px solid #EADFD6;border-top:6px solid #D4614A;border-radius:18px;max-width:520px;width:100%;padding:24px 24px 20px;box-shadow:0 18px 50px rgba(58,31,54,.35);direction:rtl;text-align:right}
.rn-kicker{margin:0 0 6px;color:#D4614A;font-size:13px;font-weight:700}
.rn-card h2{margin:0 0 12px;font-size:21px;line-height:1.5;color:#3A1F36}
.rn-ar{margin:0 0 12px;font-size:15px;line-height:1.9;text-align:justify}
.rn-en{margin:0 0 18px;font-size:13px;line-height:1.7;color:#6B5A66;text-align:justify}
.rn-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.rn-ok{background:#D4614A;color:#fff;border:0;border-radius:12px;padding:10px 22px;font-weight:700;font-size:15px;cursor:pointer}
.rn-ok:disabled{opacity:.6;cursor:default}
.rn-more{color:#8E7F8A;font-size:13px}
`;
