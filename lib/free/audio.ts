// P86-ب (تكملة): القراءة الصوتية لمقال الأسبوع — صوت المتصفح المدمج (Web Speech API).
// لا ملفات ولا تخزين ولا خدمة خارجية. النص المعتمد يُقرأ في المتصفح.
// الاعتماد يعني أن مراجعاً استمع إلى القراءة وأقرّها، ولا يُعرض الصوت للعامة قبله.
import type { PublicLang, TrStatus } from './content';

export const AUDIO_LANGS = ['ar', 'en', 'fr'] as const;
export type AudioLang = (typeof AUDIO_LANGS)[number];
export type AudioStatus = 'none' | 'approved';
export const SPEECH_LOCALE: Record<AudioLang, string> = { ar: 'ar-SA', en: 'en-US', fr: 'fr-FR' };
export const AI_DISCLOSURE: Record<PublicLang, string> = {
  ar: 'قراءة صوتية بصوت آلي من المتصفح، ومراجعة بشرية. النص المكتوب هو المرجع.',
  en: 'Automated browser voice, reviewed by a person. The written text is the reference.',
  fr: 'Lecture vocale automatique du navigateur, relue par une personne. Le texte écrit fait foi.',
};

/** اعتماد القراءة: الطاقم الكاتب فقط، على مقال منشور، ولا يعتمد الكاتب ولا المترجم قراءته. */
export function approveAudioTransition(
  article: { status: string; author_id: string | null; translator_id: string | null },
  audioStatus: AudioStatus,
  lang: AudioLang,
  textStatus: TrStatus | 'ar',
  actorId: string,
  isStaffWriter: boolean,
): { ok: true } | { ok: false; error: string } {
  if (!isStaffWriter) return { ok: false, error: 'forbidden' };
  if (article.status !== 'published') return { ok: false, error: 'not_published' };
  if (lang !== 'ar' && textStatus !== 'approved') return { ok: false, error: 'text_not_approved' };
  if (audioStatus === 'approved') return { ok: false, error: 'already_approved' };
  if (article.author_id === actorId) return { ok: false, error: 'author_self_approval' };
  if (lang !== 'ar' && article.translator_id === actorId) return { ok: false, error: 'translator_self_approval' };
  return { ok: true };
}

/** هل تُعرض القراءة للعامة؟ مقال منشور + قراءة معتمدة + ترجمة معتمدة لغير العربية. */
export function audioPublic(article: { status: string }, audioStatus: AudioStatus, lang: AudioLang, textStatus: TrStatus | 'ar'): boolean {
  if (article.status !== 'published') return false;
  if (audioStatus !== 'approved') return false;
  if (lang !== 'ar' && textStatus !== 'approved') return false;
  return true;
}
