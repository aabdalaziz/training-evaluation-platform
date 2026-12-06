/**
 * موسوعة أثر — العرض العام. خالصة (بلا مكتبات خادم).
 * لا يُعرض للزوار إلا: المصطلح والتعريف والباب والاختصار.
 * ملاحظات التحقق ومصادر الادعاءات السابقة داخلية للطاقم فقط ولا تُرسل أبداً.
 */

export const GLOSSARY_STATUSES = ['draft', 'published', 'retired'] as const;
export type GlossaryStatus = typeof GLOSSARY_STATUSES[number];

export type PublicEntry = {
  id: string;
  chapter_id: number;
  chapter_ar: string;
  term_ar: string;
  term_en: string | null;
  term_fr: string | null;
  acronym: string | null;
  definition_ar: string;
};

const s = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null);

/** يحوّل صفاً من glossary_entries إلى الشكل العام. يُعيد null إن كان الصف غير صالح للعرض. */
export function publicEntry(row: Record<string, any>): PublicEntry | null {
  const term_ar = s(row.term_ar);
  const definition_ar = s(row.operational_definition_ar);
  const chapter_id = Number(row.chapter_id);
  if (!term_ar || !definition_ar || !Number.isInteger(chapter_id)) return null;
  return {
    id: String(row.id),
    chapter_id,
    chapter_ar: s(row.chapter_ar) || `الباب ${chapter_id}`,
    term_ar,
    term_en: s(row.term_en),
    term_fr: s(row.term_fr),
    acronym: s(row.acronym),
    definition_ar,
  };
}

/** ترتيب عربي بسيط حسب الباب ثم المصطلح. */
export function sortPublic(items: PublicEntry[]): PublicEntry[] {
  return [...items].sort((a, b) => a.chapter_id - b.chapter_id || a.term_ar.localeCompare('ar'));
}
