// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PortalShell, useLang } from '../../components/PortalShell';
import { Channel, type ChannelMedia } from '../../components/Channel';
import { supabase } from '../../../lib/supabase/client';
import { KIND_AR, ABOUT_AR, VOICE_KINDS, VOICE_ABOUT, VOICE_MIN, VOICE_MAX, VOICE_NAME_MAX, type VoiceKind, type VoiceAbout } from '../../../lib/voices/voices';

export default function WriteVoicePage() { return <PortalShell><Inner /></PortalShell>; }

function Inner() {
  const { lang } = useLang();
  const ar = lang === 'ar';
  const [tok, setTok] = useState<string>('');
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [kind, setKind] = useState<VoiceKind>('learner');
  const [about, setAbout] = useState<VoiceAbout>('athar');
  const [body, setBody] = useState('');
  const [consentName, setConsentName] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [consentPublish, setConsentPublish] = useState(false);
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [saved, setSaved] = useState('');

  useEffect(() => {
    supabase().auth.getSession().then(({ data }) => {
      const t = data.session?.access_token || '';
      setTok(t); setLoggedIn(!!t);
    });
  }, []);

  async function post(action: 'submit' | 'save_draft' | 'send_draft') {
    setErr(''); setSaved(''); setBusy(true);
    try {
      const res = await fetch('/api/voices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({
          action: action === 'submit' ? undefined : action,
          id: action === 'send_draft' || action === 'save_draft' ? (draftId || undefined) : undefined,
          kind, about, body, consent_name: consentName, display_name: consentName ? displayName : null, consent_publish: consentPublish, media_id: mediaId,
        }),
      });
      const j = await res.json();
      if (!res.ok || !j.success) { setErr(j.error || (ar ? 'تعذّر الإرسال' : 'Could not send')); return; }
      if (action === 'save_draft') { setDraftId(j.id); setSaved(ar ? 'حُفظت المسودة. لم تُرسل بعد.' : 'Draft saved. Not sent yet.'); return; }
      setDone(true);
    } catch {
      setErr(ar ? 'تعذّر الاتصال. حاول مرة أخرى.' : 'Connection failed. Try again.');
    } finally { setBusy(false); }
  }

  const label = (t: string) => <div style={{ fontWeight: 700, margin: '14px 0 6px' }}>{t}</div>;

  return (
    <main className="pt-main">
      <section className="pt-pagehead"><div className="pt-wrap">
        <div className="pt-crumbs"><Link href="/">{ar ? 'الرئيسة' : 'Home'}</Link> / <Link href="/voices">{ar ? 'قالوا عن أثر' : 'What they say about Athar'}</Link> / <span>{ar ? 'اكتب رأيك' : 'Share'}</span></div>
        <h1>{ar ? 'اكتب رأيك في أَثَر' : 'Share your view of Athar'}</h1>
        <p>{ar ? 'اكتب، أو تكلّم، أو صوّر دقيقة. لا يُنشر شيء دون موافقتك، ولا يُنشر إلا بعد مراجعة بشرية.' : 'Write, speak, or record up to 90 seconds. Nothing is published without your consent, and only after human review.'}</p>
      </div></section>

      <section className="pt-sec"><div className="pt-wrap" style={{ maxWidth: 720 }}>
        {loggedIn === false && (
          <p>{ar ? 'سجّل دخولك أولاً لتكتب رأيك. ' : 'Please sign in first. '}<Link href="/login">{ar ? 'تسجيل الدخول' : 'Sign in'}</Link></p>
        )}

        {done ? (
          <p>{ar ? 'شكرًا. استلمنا رأيك، وسيظهر عامًّا بعد مراجعته إن وافقت على النشر.' : 'Thank you. We received your view. It will appear publicly after review, if you agreed to publish.'}</p>
        ) : loggedIn && (
          <>
            {label(ar ? 'أنت' : 'You')}
            <select value={kind} onChange={e => setKind(e.target.value as VoiceKind)} aria-label={ar ? 'نوع الكاتب' : 'Author type'}>
              {VOICE_KINDS.map(k => <option key={k} value={k}>{ar ? KIND_AR[k] : k}</option>)}
            </select>

            {label(ar ? 'عن ماذا؟' : 'About')}
            <select value={about} onChange={e => setAbout(e.target.value as VoiceAbout)} aria-label={ar ? 'موضوع الرأي' : 'Topic'}>
              {VOICE_ABOUT.map(a => <option key={a} value={a}>{ar ? ABOUT_AR[a] : a}</option>)}
            </select>

            {label(ar ? 'رأيك' : 'Your view')}
            <Channel
              lang={lang} value={body} onChange={setBody} tok={tok} maxLength={VOICE_MAX} rows={7}
              placeholder={ar ? `ما الذي تريد أن يعرفه غيرك عن تجربتك؟ (${VOICE_MIN}–${VOICE_MAX} حرفًا)` : `What should others know about your experience? (${VOICE_MIN}–${VOICE_MAX} characters)`}
              context={{ type: 'free', title: ar ? 'قالوا عن أثر' : 'What they say about Athar' }}
              onMedia={(m: ChannelMedia) => setMediaId(m.id)}
            />

            {label(ar ? 'الخصوصية' : 'Privacy')}
            <label style={{ display: 'block', margin: '6px 0' }}>
              <input type="checkbox" checked={consentPublish} onChange={e => setConsentPublish(e.target.checked)} />{' '}
              {ar ? 'أوافق على نشر رأيي عامًّا بعد مراجعته (دون اسم إن لم أوافق على الاسم).' : 'I agree to publish my view after review (anonymously unless I agree to show my name).'}
            </label>
            <label style={{ display: 'block', margin: '6px 0' }}>
              <input type="checkbox" checked={consentName} onChange={e => setConsentName(e.target.checked)} />{' '}
              {ar ? 'أوافق على إظهار اسمي مع الرأي.' : 'I agree to show my name with the view.'}
            </label>
            {consentName && (
              <input value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={VOICE_NAME_MAX}
                placeholder={ar ? 'الاسم الذي يظهر' : 'Display name'} aria-label={ar ? 'الاسم الذي يظهر' : 'Display name'} />
            )}

            {err && <p role="alert" style={{ color: '#9b1c1c', marginTop: 12 }}>{err}</p>}

            <div style={{ marginTop: 18 }}>
              <button className="pt-btn" disabled={busy || body.trim().length < VOICE_MIN} onClick={() => post(draftId ? 'send_draft' : 'submit')}>
                {busy ? (ar ? 'جارٍ الإرسال…' : 'Sending…') : (ar ? 'أرسل رأيي' : 'Send my view')}
              </button>
              <button className="pt-btn" style={{ marginInlineStart: 8 }} disabled={busy || body.trim().length < VOICE_MIN} onClick={() => post('save_draft')}>
                {ar ? 'احفظ كمسودة' : 'Save as draft'}
              </button>
              {saved && <p style={{ marginTop: 8 }}>{saved}</p>}
            </div>
          </>
        )}
      </div></section>
    </main>
  );
}
