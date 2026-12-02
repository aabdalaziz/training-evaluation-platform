  const idx = days.findIndex((d) => d.date >= today); const d = days[idx];
  return { kind: 'running', day: d.date === today ? d.n : Math.max(1, d.n - 1), total: days.length, isClassDay: d.date === today };
}

/** اختيار لغة الواجهة: ?lang= → المحفوظة → لغة المتصفّح (fr/ar) → en */
export function pickLang(query?: string | null, saved?: string | null, browser?: string | null): HubLang {
  const ok = (x?: string | null): x is HubLang => !!x && (HUB_LANGS as string[]).includes(x);
  if (ok(query)) return query; if (ok(saved)) return saved;
  const b = String(browser || '').toLowerCase(); if (b.startsWith('fr')) return 'fr'; if (b.startsWith('ar')) return 'ar'; return 'en';
}

const LOCALE: Record<HubLang, string> = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-SA-u-nu-latn-ca-gregory' };
export function fmtDay(date: string, lang: HubLang, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string {
  return new Date(date + 'T00:00:00Z').toLocaleDateString(LOCALE[lang], { ...o, timeZone: 'UTC' });
}

/* ───────── P93: فيديو «Votre parcours en cinq étapes» (P90) على صفحة المجموعة ───────── */
export const VIDEO = {
  files: { fr: '/video/parcours-fr.mp4', en: '/video/parcours-en.mp4', ar: '/video/parcours-ar.mp4' } as Record<HubLang, string>,
  poster: '/video/parcours-poster.jpg',
  available: ['fr'] as HubLang[],   // تُضاف en/ar عند نشرهما
  minutes: 3,
};
/** ملفّ الفيديو للغة المطلوبة — وإلّا الفرنسيّ (الأصل) */
export function videoFor(lang: HubLang): { src: string; lang: HubLang } { const l = VIDEO.available.includes(lang) ? lang : 'fr'; return { src: VIDEO.files[l], lang: l }; }

/* ───────── P92: صفحة الحضور /attend بالفرنسيّة ───────── */
/** هل هذه الجلسة لمجموعة فرنسا؟ (الـRPC العامّ لا يُعيد program_id؛ نستدلّ من الرمز/العنوان/اسم البرنامج) */
export function isFranceSession(x: { token?: string | null; title?: string | null; program_name?: string | null; program_name_en?: string | null }): boolean {
  const tk = String(x.token || '').toUpperCase();
  if (/^FR\d{2}[0-9A-Z]{6}$/.test(tk)) return true;
  if ((x.title || '').includes('مجموعة فرنسا')) return true;
  return /france cohort/i.test(x.program_name_en || '') || (x.program_name || '').includes('مجموعة فرنسا');
}
/** عنوان الجلسة الفرنسيّ: «Jour 3 · mardi 8 décembre» (يُشتقّ من التاريخ، لا من العنوان العربيّ) */
export function attendTitleFr(session_date: string, days: HubDay[] = cohortDays()): string {
  const d = days.find(x => x.date === session_date);
  const day = fmtDay(session_date, 'fr');
  return d ? `Jour ${d.n} / ${days.length} · ${day}` : day;
}
/** اسم البرنامج كما يظهر للطالبة الفرنسيّة */
export const ATTEND_PROGRAM_FR = FRANCE.certificate.programNameFr;

/* ───────── النصوص ───────── */
export type HubText = {
