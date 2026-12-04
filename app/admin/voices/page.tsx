// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
'use client';

/**
 * /admin/voices — P85 «أصوات عن أَثَر» للطاقم
 * طابور الآراء بانتظار الاعتماد. الإنسان يقرأ، ويعتمد أو يرفض. لا يُعرض معرّف المستخدم ولا بريده.
 * الاعتماد يتطلب موافقة الكاتب على النشر (يفرضها الخادم أيضًا).
 */
import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase/client';

type Item = { id: string; status: 'pending' | 'approved' | 'rejected'; kind_ar: string; about_ar: string; body: string; consent_name: boolean; display_name: string | null; consent_publish: boolean; media_id: string | null; created_at: string };

export default function AdminVoicesPage() {
  const [tok, setTok] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<'pending' | 'all'>('pending');

  async function load(t: string, m: 'pending' | 'all' = mode) {
    setLoading(true);
    const res = await fetch(`/api/voices?queue=${m === 'all' ? 'all' : '1'}`, { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' });
    const j = await res.json();
    if (!res.ok || !j.success) setMsg(j.error || 'تعذّر التحميل');
    else setItems(j.voices || []);
    setLoading(false);
  }

  useEffect(() => {
    supabase().auth.getSession().then(({ data }) => {
      const t = data.session?.access_token || '';
      setTok(t);
      if (t) load(t); else { setMsg('سجّل دخولك بحساب الطاقم.'); setLoading(false); }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function decide(id: string, action: 'approve' | 'reject') {
    setMsg('');
    const res = await fetch('/api/voices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
      body: JSON.stringify({ action, id, reason: reasons[id] || '' }),
    });
    const j = await res.json();
    if (!res.ok || !j.success) { setMsg(j.error || 'تعذّر تنفيذ القرار'); return; }
    await load(tok, mode);
  }

  function switchMode(m: 'pending' | 'all') {
    setMode(m);
    if (tok) load(tok, m);
  }

  return (
    <main style={{ padding: 24, maxWidth: 820, margin: '0 auto' }}>
      <h1>أصوات عن أَثَر — الاعتماد</h1>
      <p>كل رأي يُعتمد بعد قراءتك، ولا يُنشر إلا إذا وافق كاتبه على النشر.</p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button aria-pressed={mode === 'pending'} onClick={() => switchMode('pending')}>المعلّقة</button>
        <button aria-pressed={mode === 'all'} onClick={() => switchMode('all')}>الكل</button>
      </div>
      {msg && <p role="alert" style={{ color: '#9b1c1c' }}>{msg}</p>}
      {loading && <p>جارٍ التحميل…</p>}
      {!loading && items.length === 0 && !msg && <p>لا توجد آراء في هذا العرض.</p>}
      {items.map(it => (
        <section key={it.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 14, margin: '12px 0' }}>
          <div style={{ fontSize: 13, opacity: 0.8 }}>{({ pending: 'بانتظار الاعتماد', approved: 'معتمد', rejected: 'مرفوض' } as const)[it.status]} · {it.kind_ar} · {it.about_ar} · {new Date(it.created_at).toLocaleDateString('ar-SA-u-nu-latn')}</div>
          <p style={{ whiteSpace: 'pre-wrap', textAlign: 'justify' }}>{it.body}</p>
          <div style={{ fontSize: 13 }}>
            النشر: {it.consent_publish ? 'موافق' : 'غير موافق (للإدارة فقط)'} · الاسم: {it.consent_name && it.display_name ? it.display_name : 'بلا اسم'}
            {it.media_id ? ' · مرفق صوت/فيديو' : ''}
          </div>
          {it.status === 'pending' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button disabled={!it.consent_publish} onClick={() => decide(it.id, 'approve')}>اعتماد للنشر</button>
            <input
              placeholder="سبب الرفض (اختياري)" aria-label="سبب الرفض"
              value={reasons[it.id] || ''} onChange={e => setReasons({ ...reasons, [it.id]: e.target.value })}
              style={{ flex: 1, minWidth: 180 }}
            />
            <button onClick={() => decide(it.id, 'reject')}>رفض</button>
          </div>
          )}
        </section>
      ))}
    </main>
  );
}
