'use client';
// P86-ب (تكملة): قراءة صوتية بصوت المتصفح المدمج (Web Speech API) — بلا ملفات ولا خدمات خارجية.
// يُقسَّم النص إلى جمل لتفادي توقف المتصفح على النصوص الطويلة.
// القارئ يختار الصوت من أصوات جهازه المتاحة لكل لغة، ويُحفظ اختياره في متصفحه.
import { useEffect, useState, type CSSProperties } from 'react';

type Lang = 'ar' | 'en' | 'fr';
const LOCALE: Record<Lang, string> = { ar: 'ar-SA', en: 'en-US', fr: 'fr-FR' };
const LABEL: Record<Lang, { play: string; stop: string; none: string; voice: string; auto: string }> = {
  ar: { play: 'استمع', stop: 'إيقاف', none: 'القراءة الصوتية غير متاحة على هذا الجهاز.', voice: 'الصوت', auto: 'تلقائي' },
  en: { play: 'Listen', stop: 'Stop', none: 'Speech is not available on this device.', voice: 'Voice', auto: 'Automatic' },
  fr: { play: 'Écouter', stop: 'Arrêter', none: "La lecture vocale n'est pas disponible sur cet appareil.", voice: 'Voix', auto: 'Automatique' },
};
const KEY = (lang: Lang) => `athar-voice-${lang}`;
const box: CSSProperties = { background: '#fff', border: '1px solid #EADBCB', borderRadius: 12, padding: '10px 14px' };
const btn = (primary: boolean): CSSProperties => ({ background: primary ? '#D4614A' : 'transparent', color: primary ? '#fff' : '#3A1F36', border: primary ? 0 : '1px solid #D9C7B8', borderRadius: 10, padding: '7px 14px', fontWeight: 800, cursor: 'pointer', fontSize: 13 });

export default function FreeListen({ text, lang, heading, disclosure, showUnsupported = false }: { text: string; lang: Lang; heading: string; disclosure: string; showUnsupported?: boolean }) {
  const [ready, setReady] = useState<boolean | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) { setReady(false); return; }
    const synth = window.speechSynthesis;
    const check = () => {
      const list = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
      setVoices(list);
      setReady(list.length > 0);
    };
    try { setVoiceName(window.localStorage.getItem(KEY(lang)) || ''); } catch { /* تخزين غير متاح */ }
    check();
    synth.addEventListener?.('voiceschanged', check);
    return () => { synth.removeEventListener?.('voiceschanged', check); synth.cancel(); };
  }, [lang]);

  if (ready === null) return null;
  if (!ready && !showUnsupported) return null;

  if (!ready) {
    return (
      <div style={box}>
        <div style={{ fontWeight: 800, color: '#3A1F36', fontSize: 14, marginBottom: 6 }}>{heading}</div>
        <div style={{ fontSize: 12, color: '#8A7A84' }}>{LABEL[lang].none}</div>
      </div>
    );
  }

  const chooseVoice = (name: string) => {
    setVoiceName(name);
    try { window.localStorage.setItem(KEY(lang), name); } catch { /* تخزين غير متاح */ }
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); }
  };

  const play = () => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const chosen = voices.find((v) => v.name === voiceName);
    const parts = text.split(/\n+|(?<=[.!?؟])\s+/).map((s) => s.trim()).filter(Boolean);
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = LOCALE[lang];
      if (chosen) u.voice = chosen;
      if (i === parts.length - 1) { u.onend = () => setSpeaking(false); u.onerror = () => setSpeaking(false); }
      synth.speak(u);
    });
    setSpeaking(true);
  };
  const stop = () => { window.speechSynthesis.cancel(); setSpeaking(false); };

  return (
    <div style={box}>
      <div style={{ fontWeight: 800, color: '#3A1F36', fontSize: 14, marginBottom: 8 }}>{heading}</div>
      {voices.length > 1 && (
        <div style={{ marginBottom: 8 }}>
          <label style={{ fontSize: 12, color: '#8A7A84' }}>{LABEL[lang].voice}
            <select value={voiceName} onChange={(e) => chooseVoice(e.target.value)} style={{ marginInlineStart: 6, padding: '4px 8px', borderRadius: 8, border: '1px solid #D9C7B8', fontSize: 12, fontFamily: 'inherit', maxWidth: 260 }}>
              <option value="">{LABEL[lang].auto}</option>
              {voices.map((v) => <option key={`${v.name}|${v.lang}`} value={v.name}>{v.name} ({v.lang})</option>)}
            </select>
          </label>
        </div>
      )}
      {speaking
        ? <button type="button" onClick={stop} style={btn(false)}>{LABEL[lang].stop}</button>
        : <button type="button" onClick={play} style={btn(true)}>{LABEL[lang].play}</button>}
      <div style={{ fontSize: 12, color: '#8A7A84', marginTop: 6 }}>{disclosure}</div>
    </div>
  );
}
