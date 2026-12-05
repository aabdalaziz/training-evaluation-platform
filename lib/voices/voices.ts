// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * P85 «أصوات عن أَثَر» — الرأي الذي يكتبه الناس عن التجربة، ويُعرض عامًّا بعد الاعتماد البشري فقط.
 * منطق صافٍ بلا اعتماديات خادمية (يُستورد من المتصفح والخادم معًا).
 *  · لا يُنشر رأي دون موافقة الكاتب على النشر «consent_publish» ثم اعتماد بشري من الطاقم.
 *  · الاسم يظهر فقط إذا وافق الكاتب «consent_name» ، وإلا يبقى الرأي بلا اسم.
 *  · العرض العام يبدأ عند K = 5 آراء معتمدة على الأقل، ولا يُعرض أي عدد.
 *  · لا يُرجع العرض العام معرّف المستخدم ولا بريده أبدًا.
 *  · لا ذكاء اصطناعي يحكم على الرأي أو يعدّله؛ الكاتب يكتب، والإنسان يعتمد.
 */

export const VOICE_K = 5;
export const VOICE_MIN = 20;
export const VOICE_MAX = 1500;
export const VOICE_NAME_MAX = 40;
export const VOICE_REASON_MAX = 200;
export const VOICE_DAILY_MAX = 3;
export const VOICE_PUBLIC_MAX = 12;

export const VOICE_KINDS = ['learner', 'trainer', 'organization', 'practitioner', 'other'] as const;
export const VOICE_ABOUT = ['athar', 'program', 'trainer', 'platform', 'other'] as const;
export type VoiceKind = typeof VOICE_KINDS[number];
export type VoiceAbout = typeof VOICE_ABOUT[number];
export type VoiceStatus = 'draft' | 'pending' | 'approved' | 'rejected';

export const KIND_AR: Record<VoiceKind, string> = {
  learner: 'متدرّب', trainer: 'مدرّب', organization: 'جهة', practitioner: 'ممارس', other: 'آخر',
};
export const ABOUT_AR: Record<VoiceAbout, string> = {
  athar: 'عن أَثَر', program: 'عن برنامج', trainer: 'عن مدرّب', platform: 'عن المنصة', other: 'أخرى',
};

export type VoiceInput = {
  kind: VoiceKind; about: VoiceAbout; body: string;
  consent_name: boolean; display_name: string | null; consent_publish: boolean; media_id: string | null;
};

export type VoiceRow = VoiceInput & { id: string; user_id: string; status: VoiceStatus; created_at: string };

export type ValidResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** إزالة محارف التحكم والمسافات الزائدة. */
export function cleanText(s: unknown): string {
  return String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
}

/** يتحقق من مدخلات الرأي الجديد. */
export function validateVoice(raw: unknown): ValidResult<VoiceInput> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kind = String(r.kind || '') as VoiceKind;
  const about = String(r.about || '') as VoiceAbout;
  if (!(VOICE_KINDS as readonly string[]).includes(kind)) return { ok: false, error: 'اختر نوع الكاتب من القائمة.' };
  if (!(VOICE_ABOUT as readonly string[]).includes(about)) return { ok: false, error: 'اختر موضوع الرأي من القائمة.' };
  const body = cleanText(r.body);
  if (body.length < VOICE_MIN) return { ok: false, error: `الرأي قصير جدًا (لا يقل عن ${VOICE_MIN} حرفًا).` };
  if (body.length > VOICE_MAX) return { ok: false, error: `الرأي طويل (الحد ${VOICE_MAX} حرفًا).` };
  const consent_publish = r.consent_publish === true;   // بدونها يبقى الرأي للإدارة فقط
  const consent_name = r.consent_name === true;
  let display_name: string | null = null;
  if (consent_name) {
    display_name = cleanText(r.display_name);
    if (!display_name) return { ok: false, error: 'اكتب الاسم الذي تريد أن يظهر، أو ألغِ الموافقة على الاسم.' };
    if (display_name.length > VOICE_NAME_MAX) return { ok: false, error: `الاسم طويل (الحد ${VOICE_NAME_MAX} حرفًا).` };
  }
  const media_id = typeof r.media_id === 'string' && /^[0-9a-f-]{20,40}$/i.test(r.media_id) ? r.media_id : null;
  return { ok: true, value: { kind, about, body, consent_name, display_name, consent_publish, media_id } };
}

/** صيغة العرض العامة: بلا معرّف ولا بريد، والاسم فقط إذا أذن الكاتب. */
export type PublicQuote = { id: string; kind_ar: string; about_ar: string; body: string; name: string | null; created_at: string };

/** يعيد المقتطفات المعتمدة فقط، ولا يعرض شيئًا قبل بلوغ K. العدد يظهر فقط عند بلوغ K (قرار المستخدم). */
export function publicQuotes(rows: VoiceRow[], k = VOICE_K): { ready: boolean; total: number; quotes: PublicQuote[] } {
  const approved = rows.filter(r => r.status === 'approved' && r.consent_publish);
  if (approved.length < k) return { ready: false, total: 0, quotes: [] };
  const quotes = approved
    .slice()
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .slice(0, VOICE_PUBLIC_MAX)
    .map(r => ({
      id: r.id,
      kind_ar: KIND_AR[r.kind] || '',
      about_ar: ABOUT_AR[r.about] || '',
      body: r.body,
      name: r.consent_name && r.display_name ? r.display_name : null,
      created_at: r.created_at,
    }));
  return { ready: true, total: approved.length, quotes };
}

/** هل بلغ الكاتب حدّ الإرسال اليومي؟ */
/** بداية اليوم التقويمي بتوقيت الرياض (UTC+3، بلا توقيت صيفي) كطابع زمني بالمللي ثانية. */
export function startOfRiyadhDayMs(nowMs: number): number {
  const OFFSET = 3 * 60 * 60 * 1000;
  const DAY = 24 * 60 * 60 * 1000;
  return Math.floor((nowMs + OFFSET) / DAY) * DAY - OFFSET;
}

export function overDailyLimit(countToday: number): boolean {
  return countToday >= VOICE_DAILY_MAX;
}
