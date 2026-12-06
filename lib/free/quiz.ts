// P86-F — اختبار قصير لكل مادة في المساحة الحرة: 3 أسئلة، لكل سؤال 3 خيارات وإجابة واحدة وشرح.
// لا يُحفظ أي شيء عن أداء القارئ: التصحيح يتم في لحظته فقط.
// الإجابات الصحيحة لا تُرسل مع الأسئلة؛ تُكشف بعد الإجابة عبر POST /api/free/quiz.

export const QUIZ_QUESTIONS = 3;
export const QUIZ_OPTIONS = 3;
export const QUIZ_Q_MIN = 10, QUIZ_Q_MAX = 160;
export const QUIZ_OPT_MAX = 120;
export const QUIZ_EXPL_MIN = 10, QUIZ_EXPL_MAX = 240;

export type QuizQuestion = { q: string; options: string[]; answer: number; explanation: string };
export type QuizData = { questions: QuizQuestion[] };

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function validateQuiz(input: unknown): { ok: true; value: QuizData } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const qs = (input && typeof input === 'object' && Array.isArray((input as any).questions)) ? (input as any).questions : null;
  if (!qs) return { ok: false, errors: ['الاختبار يحتاج قائمة أسئلة'] };
  if (qs.length !== QUIZ_QUESTIONS) return { ok: false, errors: [`عدد الأسئلة ${QUIZ_QUESTIONS} بالضبط`] };

  const questions: QuizQuestion[] = [];
  qs.forEach((raw: any, i: number) => {
    const n = i + 1;
    const q = str(raw?.q);
    if (q.length < QUIZ_Q_MIN || q.length > QUIZ_Q_MAX) errors.push(`السؤال ${n}: بين ${QUIZ_Q_MIN} و${QUIZ_Q_MAX} حرفاً`);
    const options = Array.isArray(raw?.options) ? raw.options.map(str) : [];
    if (options.length !== QUIZ_OPTIONS) errors.push(`السؤال ${n}: ${QUIZ_OPTIONS} خيارات بالضبط`);
    else if (options.some((o: string) => !o || o.length > QUIZ_OPT_MAX)) errors.push(`السؤال ${n}: كل خيار مطلوب، وبحد ${QUIZ_OPT_MAX} حرفاً`);
    else if (new Set(options).size !== options.length) errors.push(`السؤال ${n}: الخيارات يجب أن تختلف`);
    const answer = Number(raw?.answer);
    if (!Number.isInteger(answer) || answer < 0 || answer >= QUIZ_OPTIONS) errors.push(`السؤال ${n}: حدّد الإجابة الصحيحة`);
    const explanation = str(raw?.explanation);
    if (explanation.length < QUIZ_EXPL_MIN || explanation.length > QUIZ_EXPL_MAX) errors.push(`شرح السؤال ${n}: بين ${QUIZ_EXPL_MIN} و${QUIZ_EXPL_MAX} حرفاً`);
    questions.push({ q, options, answer, explanation });
  });

  return errors.length ? { ok: false, errors } : { ok: true, value: { questions } };
}

/** ما يراه القارئ قبل الإجابة: الأسئلة والخيارات فقط. */
export function publicQuiz(data: unknown): { questions: { q: string; options: string[] }[] } | null {
  const qs = (data && typeof data === 'object' && Array.isArray((data as any).questions)) ? (data as any).questions : null;
  if (!qs || qs.length !== QUIZ_QUESTIONS) return null;
  return { questions: qs.map((x: any) => ({ q: String(x.q), options: (x.options || []).map(String) })) };
}

/** تصحيح لحظي: يعيد الإجابة الصحيحة والشرح لكل سؤال بعد الإجابة، ولا يحفظ شيئاً. */
export function gradeQuiz(data: unknown, answers: unknown):
  | { ok: true; score: number; results: { correct: boolean; answer: number; explanation: string }[] }
  | { ok: false; error: string } {
  const qs = (data && typeof data === 'object' && Array.isArray((data as any).questions)) ? (data as any).questions : null;
  if (!qs || qs.length !== QUIZ_QUESTIONS) return { ok: false, error: 'no_quiz' };
  if (!Array.isArray(answers) || answers.length !== QUIZ_QUESTIONS) return { ok: false, error: 'bad_answers' };
  const picks = answers.map((a) => Number(a));
  if (picks.some((a) => !Number.isInteger(a) || a < 0 || a >= QUIZ_OPTIONS)) return { ok: false, error: 'bad_answers' };
  const results: { correct: boolean; answer: number; explanation: string }[] = qs.map((x: any, i: number) => ({ correct: picks[i] === Number(x.answer), answer: Number(x.answer), explanation: String(x.explanation) }));
  return { ok: true, score: results.filter((r) => r.correct).length, results };
}
