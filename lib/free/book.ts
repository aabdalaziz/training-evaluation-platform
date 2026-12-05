// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * P86-هـ — «ملخص الكتاب» (نوع `book` داخل المساحة الحرة).
 *  · ملخص لكتاب واحد: لماذا يستحق القراءة · من 3 إلى 5 أفكار · خلاصة للتطبيق · لمن يُوصى به
 *  · الحقوق والمصدر إلزاميان لغير «محتوانا»، ولا اقتباس طويل من الكتاب
 *  · زمن القراءة يُحسب من عدد الكلمات ولا يُدّعى
 *  · العرض العام لا يحمل أي معرّف مستخدم
 *  خالصة (بلا مكتبات خادم).
 */
import { RIGHTS, type Rights } from './content';
import { wordCount, readMinutes } from './lesson';

export const BOOK_TITLE_MIN = 5, BOOK_TITLE_MAX = 120;
export const BOOK_AUTHOR_MIN = 3, BOOK_AUTHOR_MAX = 120;
export const BOOK_PUBLISHER_MAX = 120;
export const BOOK_YEAR_MIN = 1900, BOOK_YEAR_MAX = 2100;
export const BOOK_WHY_MIN = 40, BOOK_WHY_MAX = 160;           // كلمات
export const BOOK_POINTS_MIN = 3, BOOK_POINTS_MAX = 5;         // عدد الأفكار
export const BOOK_POINT_MIN = 20, BOOK_POINT_MAX = 60;         // كلمات لكل فكرة
export const BOOK_TAKEAWAY_MIN = 10, BOOK_TAKEAWAY_MAX = 300;  // أحرف
export const BOOK_FOR_MIN = 10, BOOK_FOR_MAX = 160;            // أحرف
export const BOOK_TOTAL_MIN = 350, BOOK_TOTAL_MAX = 700;       // كلمات الملخص كله
export const BOOK_SOURCE_MIN = 3, BOOK_SOURCE_MAX = 200;

export type BookData = { author: string; publisher: string | null; year: number | null; why: string; points: string[]; takeaway: string; for_whom: string };
export type BookInput = { title: unknown; rights: unknown; source: unknown } & Record<string, unknown>;
export type BookClean = { title: string; rights: Rights; source: string | null; data: BookData; body: string };

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');

/** نص الملخص المركّب (يُخزَّن في body_ar للبحث والطول) */
export function composeBook(d: BookData): string {
  return [d.why, ...d.points, d.takeaway].join('\n\n');
}

export function validateBook(input: BookInput): { ok: true; value: BookClean } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const title = str(input.title);
  const author = str(input.author);
  const publisher = str(input.publisher) || null;
  const yearRaw = input.year;
  const year = yearRaw === '' || yearRaw === null || yearRaw === undefined ? null : Number(yearRaw);
  const why = str(input.why);
  const takeaway = str(input.takeaway);
  const for_whom = str(input.for_whom);
  const rawPoints = Array.isArray(input.points) ? input.points : [];
  const points = rawPoints.map(str).filter(Boolean);
  const rights = input.rights as Rights;
  const source = str(input.source) || null;

  if (title.length < BOOK_TITLE_MIN || title.length > BOOK_TITLE_MAX) errors.push(`عنوان الكتاب بين ${BOOK_TITLE_MIN} و${BOOK_TITLE_MAX} حرفاً`);
  if (author.length < BOOK_AUTHOR_MIN || author.length > BOOK_AUTHOR_MAX) errors.push(`اسم المؤلف بين ${BOOK_AUTHOR_MIN} و${BOOK_AUTHOR_MAX} حرفاً`);
  if (publisher && publisher.length > BOOK_PUBLISHER_MAX) errors.push(`الناشر حتى ${BOOK_PUBLISHER_MAX} حرفاً`);
  if (year !== null && (!Number.isInteger(year) || year < BOOK_YEAR_MIN || year > BOOK_YEAR_MAX)) errors.push(`سنة الإصدار بين ${BOOK_YEAR_MIN} و${BOOK_YEAR_MAX}`);
  const whyWords = wordCount(why);
  if (whyWords < BOOK_WHY_MIN || whyWords > BOOK_WHY_MAX) errors.push(`«لماذا يستحق القراءة» بين ${BOOK_WHY_MIN} و${BOOK_WHY_MAX} كلمة`);
  if (points.length < BOOK_POINTS_MIN || points.length > BOOK_POINTS_MAX) errors.push(`عدد الأفكار بين ${BOOK_POINTS_MIN} و${BOOK_POINTS_MAX}`);
  else if (points.some((p) => wordCount(p) < BOOK_POINT_MIN || wordCount(p) > BOOK_POINT_MAX)) errors.push(`كل فكرة بين ${BOOK_POINT_MIN} و${BOOK_POINT_MAX} كلمة`);
  if (takeaway.length < BOOK_TAKEAWAY_MIN || takeaway.length > BOOK_TAKEAWAY_MAX) errors.push(`الخلاصة للتطبيق بين ${BOOK_TAKEAWAY_MIN} و${BOOK_TAKEAWAY_MAX} حرفاً`);
  if (for_whom.length < BOOK_FOR_MIN || for_whom.length > BOOK_FOR_MAX) errors.push(`«لمن يُوصى به» بين ${BOOK_FOR_MIN} و${BOOK_FOR_MAX} حرفاً`);
  if (!(RIGHTS as readonly string[]).includes(rights)) errors.push('حدّد حالة الحقوق');
  if (rights && rights !== 'ours' && (!source || source.length < BOOK_SOURCE_MIN || source.length > BOOK_SOURCE_MAX)) errors.push(`المصدر بين ${BOOK_SOURCE_MIN} و${BOOK_SOURCE_MAX} حرفاً عند اختيار غير «محتوانا»`);

  const data: BookData = { author, publisher, year, why, points, takeaway, for_whom };
  const body = composeBook(data);
  const total = wordCount(body);
  if (total < BOOK_TOTAL_MIN || total > BOOK_TOTAL_MAX) errors.push(`الملخص كاملاً بين ${BOOK_TOTAL_MIN} و${BOOK_TOTAL_MAX} كلمة (الآن ${total})`);

  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { title, rights, source, data, body } };
}

/** شكل العرض العام: بلا معرّفات، والمنشور فقط */
export function publicBook(row: { slug: string; title_ar: string; book_data: BookData | null; body_ar: string; rights: string; source_ar: string | null; published_at: string | null; status: string }) {
  if (row.status !== 'published' || !row.book_data) return null;
  return {
    slug: row.slug,
    title: row.title_ar,
    author: row.book_data.author,
    publisher: row.book_data.publisher,
    year: row.book_data.year,
    why: row.book_data.why,
    points: row.book_data.points,
    takeaway: row.book_data.takeaway,
    for_whom: row.book_data.for_whom,
    rights: row.rights,
    source: row.source_ar,
    minutes: readMinutes(row.body_ar),
    published_at: row.published_at,
  };
}
