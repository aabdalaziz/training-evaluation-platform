// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/* P88 «مساحة الطالبة — France Cohort Hub» — الطبقة النقيّة (بلا React/DB): إعدادات المجموعة، الجدول، النصوص بثلاث لغات، اختيار اللغة */

export type HubLang = 'fr' | 'en' | 'ar';
export const HUB_LANGS: HubLang[] = ['fr', 'en', 'ar'];

/** إعدادات المجموعة — مصدر واحد للحقيقة (مطابق لـ P87-1-setup.sql) */
export const FRANCE = {
  programId: '101bdcac-95cc-46df-8ca9-96a2b1c903c1',
  start: '2026-12-06', end: '2026-12-24', /* P96/تصحيح: آخر يوم دراسيّ الخميس 24/12 */
  weekdays: [0, 1, 2, 3, 4] as number[],          // JS getUTCDay: 0=الأحد … 4=الخميس
  periods: [['08:00', '10:00'], ['11:00', '13:00']], /* قيد التأكيد مع المدرّبة: الاتفاق أربع ساعات في جلستين + ساعة قرآن كريم بعد العربية */
  breakAt: ['10:00', '11:00'] as [string, string],
  lateAfter: '08:30', /* قرار المالك 27/11: التأخير بعد 8:30 */
  certificate: { /* P91 — قرارات المالك 27/11 */
    lang2: 'fr' as const,
    programNameAr: 'برنامج الانغماس اللغوي — ديسمبر 2026', programNameFr: 'Programme d’immersion en arabe — Décembre 2026',
    wishTo: 'لها', sign1: { name: 'د/ أحمد عبدالعزيز', title: 'المدير الأكاديمي', title_fr: 'Directeur académique' } /* يمين */, sign2: { name: 'د/ عبدالله العتيبي', title: 'المدير العام', title_fr: 'Directeur général' } /* يسار */,
  },
  hours: 60,
  trainer: { ar: 'د. آلاء', en: 'Dr. Alaa', fr: 'Dr Alaa' },
  organiser: { ar: 'أ. عمرو سنبل', en: 'Mr. Amr Sunbul', fr: 'M. Amr Sunbul' },
  location: { ar: 'جامعة الأمير مقرن — المركز العالمي لتعليم اللغة العربية للناطقين بغيرها', en: 'Prince Mugrin University — World Center for Teaching Arabic to Non-Native Speakers', fr: 'Université Prince Mugrin — Centre mondial d’enseignement de l’arabe aux non-arabophones' },
  miaarDeadline: '2026-12-03', miaarDeadlineFr: 'jeudi 3 décembre', lastDay: '2026-12-24', lastDayFr: 'jeudi 24 décembre 2026', /* P96: آخر يوم دراسيّ */ /* P96: آخر موعد لمِعيار (انتهاء الدعوة XZ89FDXX) */
  codes: { daily: 'FRDAILY', final: 'FRFINAL' },
  links: { daily: '/e/FRDAILY', final: '/e/FRFINAL', miaar: '/miaar', login: '/france', verify: '/verify' }, /* P95: /miaar و/verify يقبلان ?lang=fr|en|ar */
  contact: { email: 'info@athar-portal.com', phone: '+966 56 444 0406', whatsapp: 'https://wa.me/966564440406' },
} as const;

export type HubDay = { n: number; date: string; dow: number };
/** أيام البرنامج (الأحد–الخميس) — نفس خوارزمية SQL: 15 يومًا */
export function cohortDays(start = FRANCE.start, end = FRANCE.end, weekdays: number[] = FRANCE.weekdays): HubDay[] {
  const out: HubDay[] = []; const d = new Date(start + 'T00:00:00Z'); const e = new Date(end + 'T00:00:00Z'); let n = 0;
  while (d <= e) { const dow = d.getUTCDay(); if (weekdays.includes(dow)) { n++; out.push({ n, date: d.toISOString().slice(0, 10), dow }); } d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}

/** اليوم بتوقيت الرياض (UTC+3) */
export function riyadhToday(now: Date = new Date()): string { return new Date(now.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10); }

export type Phase = { kind: 'before'; days: number } | { kind: 'running'; day: number; total: number; isClassDay: boolean } | { kind: 'after' };
export function phaseOf(today: string, days: HubDay[] = cohortDays()): Phase {
  const first = days[0]?.date, last = days[days.length - 1]?.date; if (!first || !last) return { kind: 'after' };
  if (today < first) return { kind: 'before', days: Math.round((Date.parse(first) - Date.parse(today)) / 86400000) };
  if (today > last) return { kind: 'after' };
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
