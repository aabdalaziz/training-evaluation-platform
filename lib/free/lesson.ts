// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * P86-د — «ركن درس 2 دقيقة» (نوع `lesson` داخل المساحة الحرة).
 *  · درس قصير واحد أسبوعياً: عنوان · هدف · نص · خطوة عملية · حقوق/مصدر
 *  · زمن القراءة يُحسب من عدد الكلمات ولا يُدّعى
 *  · العرض العام لا يحمل أي معرّف مستخدم
 *  خالصة (بلا مكتبات خادم)، تُستعمل في الواجهة والـAPI والاختبارات.
 */
import { RIGHTS, type Rights } from './content';

export const LESSON_TITLE_MIN = 5, LESSON_TITLE_MAX = 80;
export const LESSON_GOAL_MIN = 10, LESSON_GOAL_MAX = 140;
export const LESSON_WORDS_MIN = 120, LESSON_WORDS_MAX = 260;
export const LESSON_BODY_CHARS_MAX = 2000;
export const LESSON_PRACTICE_MIN = 10, LESSON_PRACTICE_MAX = 200;
export const LESSON_SOURCE_MIN = 3, LESSON_SOURCE_MAX = 200;
/** متوسط القراءة بصوت مسموع/صامت للنص العربي، للتقدير فقط */
export const WORDS_PER_MINUTE = 130;

export type LessonInput = { title: unknown; goal: unknown; body: unknown; practice: unknown; rights: unknown; source: unknown };
export type LessonClean = { title: string; goal: string; body: string; practice: string; rights: Rights; source: string | null };

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');

/** عدّ الكلمات العربية/اللاتينية بفصل المسافات (خالٍ من الفراغات الزائدة) */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** الزمن التقريبي بالدقائق (عدد صحيح موجب بالأرقام الإنجليزية) */
export function readMinutes(text: string): number {
  return Math.max(1, Math.round(wordCount(text) / WORDS_PER_MINUTE));
}

/** تحقّق من درس قبل الحفظ أو الإرسال للمراجعة. يُعيد الأخطاء بالعربية. */
export function validateLesson(input: LessonInput): { ok: true; value: LessonClean } | { ok: false; errors: string[] } {
  const title = str(input.title), goal = str(input.goal), body = str(input.body), practice = str(input.practice), source = str(input.source);
  const rights = input.rights as Rights;
  const errors: string[] = [];
  if (title.length < LESSON_TITLE_MIN || title.length > LESSON_TITLE_MAX) errors.push(`العنوان بين ${LESSON_TITLE_MIN} و${LESSON_TITLE_MAX} حرفًا`);
  if (goal.length < LESSON_GOAL_MIN || goal.length > LESSON_GOAL_MAX) errors.push(`الهدف بين ${LESSON_GOAL_MIN} و${LESSON_GOAL_MAX} حرفًا`);
  const words = wordCount(body);
  if (words < LESSON_WORDS_MIN || words > LESSON_WORDS_MAX || body.length > LESSON_BODY_CHARS_MAX) errors.push(`النص بين ${LESSON_WORDS_MIN} و${LESSON_WORDS_MAX} كلمة`);
  if (practice.length < LESSON_PRACTICE_MIN || practice.length > LESSON_PRACTICE_MAX) errors.push(`الخطوة العملية بين ${LESSON_PRACTICE_MIN} و${LESSON_PRACTICE_MAX} حرفًا`);
  if (!(RIGHTS as readonly string[]).includes(rights)) errors.push('حدّد حالة الحقوق');
  if (rights && rights !== 'ours' && (source.length < LESSON_SOURCE_MIN || source.length > LESSON_SOURCE_MAX)) errors.push(`المصدر أو الإشارة بين ${LESSON_SOURCE_MIN} و${LESSON_SOURCE_MAX} حرفًا عند اختيار غير «محتوانا»`);
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { title, goal, body, practice, rights, source: source || null } };
}

/** شكل العرض العام: بلا معرّفات، والمنشور فقط */
export function publicLesson(row: { slug: string; title_ar: string; goal_ar: string | null; body_ar: string; practice_ar: string | null; rights: string; source_ar: string | null; published_at: string | null; status: string }) {
  if (row.status !== 'published') return null;
  const body = row.body_ar.trim();
  return {
    slug: row.slug,
    title: row.title_ar,
    goal: row.goal_ar || '',
    paragraphs: body.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean),
    practice: row.practice_ar || '',
    rights: row.rights,
    source: row.source_ar,
    minutes: readMinutes(body),
    published_at: row.published_at,
  };
}

