// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * محرّك مِعيار (خادم فقط) — الجلسة الآمنة كما في مِعيار: رمز في كوكي (hash في الجدول) · التصحيح على الخادم · المستويات الماضية لا تُعدَّل
 *  + م1: مِسبار يحدّد نقطة البداية · نزول عند الإخفاق في نقطة بداية أعلى من A1 · وقت «احتياجاتي» · ربط الدعوة والحساب
 *  · عند الإنهاء: placement_reports (برمز نتيجة ML-…) + portal_placements + حدث assessed + مستوى التسجيلات — بلا مزامنة خارجية.
 *  + م2-أ: «أرضية ما قبل A1» — في التكيفي، من لم يجتز A1 يُقدَّم له 12 بندًا مصوّرًا (current_level_index = -1) ثم ينتهي الاختبار؛ النتيجة في التقرير «ما_قبل_A1».
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  PASS_PERCENT, DURATION_SECONDS, CONTENT_VERSION, MIAAR_NAMES_AR, isExamMode, isOptionId, isResponseFor, cleanText, normalizeCandidate, normalizeAccess,
  accessDuration, nextStep, calculateReport, resultCode, bankLevelIndex, levelAtIndex, hasFloor, FLOOR_INDEX,
} from './registry';
import type { Answer, Candidate, ExamMode, FinishReason, PublicForm, SecureItem, Access, Report, PoolItem } from './registry';
import { loadApprovedPool, loadPassages, formFromPool, secureItems } from './bank';
import { reweighIfDue, trustLine } from './balance';
import { openGrant, publicLedgerBadge } from './ledger';
import { hasJourney } from './growth'; /* م5-ب */
import { attachExit, mergeSkillRetake, exitLevelOf, isRetakePlan } from './exitflow'; /* م6 «عُبور» */
import { exposedCodes } from './practice'; /* م10 «مِران» */
import { listUnits, approvedFor, validateScope, tallyUnits } from './syllabus'; /* م6-ب «خريطة المنهج» */
import type { DrawOpts } from './blueprint';
import type { Stopwatch } from './timing';

/* P100-A1 «حارس الإنهاء المبكّر» (29/11 — مجموعة فرنسا: نتيجتان 0% بإجابة واحدة و8): أقلّ من MIN_VALID_ANSWERS إجابة مع إنهاء اختياري = نتيجة «غير صالحة» + إعادة تلقائية واحدة لكل بريد */
export const MIN_VALID_ANSWERS = 8;
export const AUTO_RETAKE_DAYS = 7;
/* P100-ب «قبلي/بعدي»: أغراض الدعوة التي تُحتسب «محاولة واحدة لكلّ دعوة» (لا تخضع لقاعدة البريد الواحد ولا تستهلك أذون الإعادة) */
export const PER_INVITE_PURPOSES = new Set(['pretest', 'posttest']);
export function isEarlyFinish(reason: FinishReason, answered: number, isExit: boolean, min = MIN_VALID_ANSWERS): boolean { return reason === 'quit' && !isExit && answered < min; }
import { planFromBlueprint, planFromSession, systemPlan, drawPlan, planStartIndex, nextStepPlan, examModeOf, levelVerdict, probeScoreFrom, probeBandIndexOf, TEST_TYPE_INFO } from './blueprint';
import type { Plan } from './blueprint';
import { parseMiaarReport, placementValid, evidenceSkills, effectiveLevel } from '../portal/placement';
import { usesCamera } from './witness'; /* م8-ب */

export type SessionRow = {
  id: string; token_hash: string; candidate: Candidate & { assignedItemCodes?: string[]; assignedDurationSeconds?: number; questionSource?: string; publishedFormTitle?: string; shortCells?: string[]; frozenForm?: { code: string; version: number; substituted?: string[]; variant?: 'a' | 'b'; twin?: boolean } };
  content_version: string; exam_mode: ExamMode; status: 'active' | 'completed' | 'expired' | 'abandoned'; current_level_index: number;
  started_at: string; expires_at: string; finished_at: string | null; finish_reason: FinishReason | null; report: Report | null;
  invite_id: string | null; recipient_id: string | null; user_id: string | null; start_level_index: number; direction: 'up' | 'down'; probe: { score: number; band_index: number } | null; access: Access | null;
  blueprint_id?: string | null; plan?: unknown;  /* م2-ب: الخطة المثبّتة لحظة البدء */
  proctor_mode?: 'room' | 'camera' | 'remote' | null;  /* م8-ب: وضع المراقبة المثبَّت لحظة البدء */
};
export type StartInput = { /* م8-ج */ instructionsAck?: { version: number; lang: 'ar' | 'en'; at: string } | null; candidate: unknown; examMode: unknown; probeAnswers?: unknown; access?: unknown; invite?: { unit_scope?: unknown /* م6-ب */; form_id?: string | null /* P68-ب */; id: string; label_ar: string; exam_mode: ExamMode; recipient_id?: string | null; blueprint_id?: string | null; exit?: boolean; perInvite?: boolean /* P100-ب */ } | null; proctorMode?: 'room' | 'camera' | 'remote' | null; userId?: string | null; blueprint?: unknown };
export type Result<T> = { ok: true; value: T } | { ok: false; code: string; status: number };
const fail = (code: string, status: number): Result<never> => ({ ok: false, code, status });

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const createToken = () => randomBytes(32).toString('base64url');
export const remainingSeconds = (expiresAt: string) => Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
const nowIso = () => new Date().toISOString();
const assignedCodes = (s: SessionRow): string[] => Array.isArray(s.candidate?.assignedItemCodes) ? [...new Set(s.candidate.assignedItemCodes.filter((c) => typeof c === 'string' && c.trim().length > 1))] : [];
function plan(s: SessionRow) {
  const d = s.candidate?.assignedDurationSeconds; const durationSeconds = typeof d === 'number' && d >= 300 && d <= 240 * 60 ? d : DURATION_SECONDS;
  return { durationSeconds, source: s.candidate?.questionSource || 'approved-random', title: s.candidate?.publishedFormTitle || 'سحب متوازن من البنك المعتمد', short: Array.isArray(s.candidate?.shortCells) ? s.candidate.shortCells : [] };
}
export function publicSession(s: SessionRow, answers: Answer[] = [], form: PublicForm | null = null) {
  return {
    examMode: s.exam_mode, currentLevel: levelAtIndex(s.current_level_index), currentLevelIndex: s.current_level_index, startLevelIndex: s.start_level_index, direction: s.direction,
    status: s.status, finishReason: s.finish_reason, expiresAt: s.expires_at, remainingSeconds: remainingSeconds(s.expires_at), durationSeconds: plan(s).durationSeconds,
    access: s.access, answers: Object.fromEntries(answers.map((a) => [a.question_id, a.selected_option_id])), form, plan: publicPlan(s),
    paper: s.candidate?.frozenForm?.twin ? (s.candidate.frozenForm.variant === 'b' ? 'b' : 'a') : null, /* P68-ب-2 «الجلوس بالألوان»: حرف الورقة للمراقب — لا شيء غيره */
  };
}
/** الخطة كما يراها المتصفح (بلا سلال الخبير) */
export function publicPlan(s: SessionRow) {
  const p = planFromSession(s.plan);
  if (!p) return { code: s.exam_mode === 'adaptive' ? 'SYS-PLACEMENT' : 'SYS-COMPREHENSIVE', name_ar: s.exam_mode === 'adaptive' ? TEST_TYPE_INFO.placement.name_ar : TEST_TYPE_INFO.comprehensive.name_ar, name_en: s.exam_mode === 'adaptive' ? TEST_TYPE_INFO.placement.name_en : TEST_TYPE_INFO.comprehensive.name_en, type: s.exam_mode === 'adaptive' ? 'placement' : 'comprehensive', ladder: s.exam_mode === 'adaptive' ? 'adaptive' : 'linear', levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], cut: PASS_PERCENT, floor: s.exam_mode === 'adaptive' };
  return { code: p.code, name_ar: p.name_ar, name_en: p.name_en, type: p.type, ladder: p.ladder, levels: p.levels, cut: p.cut, floor: p.floor };
}
/** اختيار الخطة: مخطّط الدعوة → رمز مخطّط عام نشط → المخطّط النظامي للنمط (من الجدول إن وُجد، وإلا الافتراضي المضمّن) */
export async function resolvePlan(db: any, input: StartInput): Promise<Result<{ plan: Plan; blueprintId: string | null }>> {
  let row: any = null;
  const code = cleanText(input.blueprint, 40);
  if (input.invite?.blueprint_id) { const r = await db.from('question_bank_blueprints').select('*').eq('id', input.invite.blueprint_id).maybeSingle(); row = r?.data || null; }  /* مخطّط الدعوة (إن حُذف: الافتراضي) */
  else if (code) {
    const r = await db.from('question_bank_blueprints').select('*').eq('code', code).eq('status', 'active').eq('is_public', true).maybeSingle();
    row = r?.data || null; if (!row) return fail('blueprint_unavailable', 404);
  }
  if (row) { const { plan, errors } = planFromBlueprint(row); if (errors.length) return fail('blueprint_invalid', 409); return { ok: true, value: { plan, blueprintId: row.id } }; }
  const mode: ExamMode = input.invite ? input.invite.exam_mode : isExamMode(input.examMode) ? input.examMode : 'adaptive';
  const sysCode = mode === 'comprehensive' ? 'SYS-COMPREHENSIVE' : 'SYS-PLACEMENT';
  const sys = await db.from('question_bank_blueprints').select('*').eq('code', sysCode).eq('status', 'active').maybeSingle();
  if (sys?.data) { const { plan, errors } = planFromBlueprint(sys.data); if (!errors.length) return { ok: true, value: { plan, blueprintId: sys.data.id as string } }; }
  return { ok: true, value: { plan: systemPlan(mode === 'comprehensive' ? 'comprehensive' : 'placement'), blueprintId: null } };
}

/** خيارات السحب للخطّة (م6-ب توازن الوحدات · «ما دُرّس فقط» · م10 استبعاد ما تدرّب عليه) — مشتركة بين بدء الجلسة وتثبيت النموذج (P68-ب) */
export async function drawOptsFor(db: any, activePlan: Plan, invite: StartInput['invite'] | undefined, email: string | null): Promise<DrawOpts | undefined> {
  const exitLvl = exitLevelOf(activePlan); let drawOpts: DrawOpts | undefined;
  if (exitLvl) { try { const units = approvedFor(await listUnits(db), exitLvl).map((u) => u.code); const only = validateScope(invite?.unit_scope, exitLvl); if (units.length || only) drawOpts = { units, only: only || undefined }; } catch { drawOpts = undefined; } }
  /* م10 «مِران»: بنود تدرّب عليها هذا البريد لا تدخل نموذج عبوره ولا إعادته (نزاهة القياس) — إن ضاق المخزون بقيت وسُجِّل في shortCells */
  if (email && (exitLvl || isRetakePlan(activePlan))) { try { const ex = await exposedCodes(db, email); if (ex.size) drawOpts = { ...(drawOpts || {}), exclude: ex }; } catch { /* اختياري */ } }
  return drawOpts;
}
/** P68-ب: بنود النموذج المثبَّت الحيّ — مع بديل فردي لبند مكشوف في «مِران» (من الخليّة نفسها، حتمي بالبذرة)
 *  P68-ب-2 «توأم النموذج»: إن كان للنموذج ورقة ب، تُختار ورقة المتقدّم حتميًا بالبريد (sha256(الرمز:البريد) → أ/ب) — ثابتة عند إعادة الدخول */
export async function frozenDraw(db: any, formId: string, pool: readonly PoolItem[], seed: string, exclude?: ReadonlySet<string>, email?: unknown): Promise<{ code: string; version: number; codes: string[]; substituted: string[]; variant: 'a' | 'b'; twin: boolean } | null> {
  const { data: f } = await db.from('question_bank_forms').select('id, code, version, status').eq('id', formId).maybeSingle(); if (!f || f.status !== 'frozen') return null;
  const { data: items } = await db.from('question_bank_form_items').select('item_code, position, variant').eq('form_id', formId).order('position', { ascending: true }).limit(1000);
  const rows = ((items || []) as any[]); const twin = rows.some((x) => x.variant === 'b'); const variant: 'a' | 'b' = twin ? (createHash('sha256').update(`${String(f.code)}:${String(email || seed || '').trim().toLowerCase()}`).digest()[0] & 1 ? 'b' : 'a') : 'a';
  const codes = rows.filter((x) => (x.variant === 'b' ? 'b' : 'a') === variant).map((x) => String(x.item_code || '')).filter(Boolean); if (!codes.length) return null;
  const byCode = new Map(pool.map((i) => [i.code, i])); if (codes.some((c) => !byCode.has(c))) return null; /* بند لم يعد معتمدًا → سحب عشوائي (يُسجَّل في questionSource) */
  const substituted: string[] = []; const used = new Set(rows.map((x) => String(x.item_code || ''))); /* البديل لا يأتي من الورقة الأخرى أيضًا (الجار يراها) */
  const out = codes.map((c, idx) => {
    if (!exclude?.has(c)) return c; const it = byCode.get(c)!;
    const alts = pool.filter((p) => p.level === it.level && p.skill === it.skill && !used.has(p.code) && !exclude.has(p.code) && (it.descriptor ? p.descriptor === it.descriptor : true) && p.passageId === it.passageId);
    const cands = alts.length ? alts : pool.filter((p) => p.level === it.level && p.skill === it.skill && !used.has(p.code) && !exclude.has(p.code) && p.passageId === it.passageId);
    if (!cands.length) return c; const h = createHash('sha256').update(`${seed}:${c}:${idx}`).digest(); const pick = cands[h[0] % cands.length]; used.add(pick.code); substituted.push(c); return pick.code;
  });
  return { code: String(f.code), version: Number(f.version || 1), codes: out, substituted, variant, twin };
}

/** هل يحق لهذا البريد البدء؟ محاولة واحدة لكل بريد إلا بموافقة إعادة غير مستهلكة (كما في مِعيار) */
export async function canStart(db: any, email: string): Promise<Result<{ retake: boolean }>> {
  const prior = await db.from('placement_reports').select('id').ilike('candidate_email', email).limit(1);
  if (prior.error) return fail('retake_check_failed', 503);
  if (!(prior.data || []).length) return { ok: true, value: { retake: false } };
  /* م5-أ: الإذن المفتوح يراعي الصلاحية والسحب (lib/miaar/ledger.ts) */
  try { const g = await openGrant(db, email); return g ? { ok: true, value: { retake: true } } : fail('retake_not_allowed', 403); } catch { return fail('retake_check_failed', 503); }
}

/** م6: دعوة نهاية المستوى لا تخضع لقاعدة «محاولة واحدة لكل بريد» (المتعلّم له تقرير تسكين سابق بطبيعته) — بل «محاولة واحدة لكل دعوة» */
async function canStartExit(db: any, email: string, inviteId: string): Promise<Result<{ retake: boolean }>> {
  const prior = await db.from('placement_reports').select('id').ilike('candidate_email', email).eq('invite_id', inviteId).limit(1);
  if (prior.error) return fail('retake_check_failed', 503);
  return (prior.data || []).length ? fail('exit_already_taken', 403) : { ok: true, value: { retake: false } };
}

export async function startSession(db: any, input: StartInput, sw?: Stopwatch): Promise<Result<{ token: string; session: ReturnType<typeof publicSession> }>> {
  const mark = (n: string) => sw?.mark(n);
  const candidate = normalizeCandidate(input.candidate); if (!candidate) return fail('invalid_start_request', 400);
  if (!isExamMode(input.examMode) && !input.invite && !cleanText(input.blueprint, 40)) return fail('invalid_start_request', 400);
  /* «سرعة مِعيار»: أربع رحلات مستقلة إلى القاعدة تجري معًا بدل التتابع (الخطّة · الأهلية · الجلسات المفتوحة · البنك) —
     كل رحلة تدفع ثمن المسافة بين Vercel وSupabase، فالتوازي يختصر الانتظار إلى أطولها لا مجموعها */
  // الجلسات النشطة المنتهية زمنًا لهذا البريد تُغلق (تجري بالتوازي؛ فحص الجلسة المفتوحة يعتمد على expires_at لا على نتيجة هذا التحديث)
  const expireOld = () => db.from('placement_secure_sessions').update({ status: 'expired', finish_reason: 'time', updated_at: nowIso() }).eq('status', 'active').lt('expires_at', nowIso()).eq('candidate_email', candidate.email);
  // جلسة نشطة واحدة لكل بريد (لا «إعادة سحب» للبنود بإعادة البدء) — الاستئناف بالكعكة، أو الانتظار حتى انتهاء مدّتها
  const openCheck = async () => { const { data: open } = await db.from('placement_secure_sessions').select('id').eq('status', 'active').gt('expires_at', nowIso()).eq('candidate_email', candidate.email).limit(1); return Array.isArray(open) && open.length > 0; };
  const bank = async () => { const passages = await loadPassages(db); const pool = await loadApprovedPool(db, passages); return { passages, pool }; };
  const [resolved, allowed, hasOpen, loaded] = await Promise.all([resolvePlan(db, input), (input.invite?.exit || input.invite?.perInvite) && input.invite.id ? canStartExit(db, candidate.email, input.invite.id) : canStart(db, candidate.email), openCheck().catch(() => false), bank().catch(() => null), expireOld().then(() => null, () => null)]);
  mark('plan+eligibility+open+pool');
  if (!resolved.ok) return resolved; if (!allowed.ok) return allowed; if (hasOpen) return fail('session_exists', 409); if (!loaded) return fail('form_unavailable', 503);
  const { plan: activePlan, blueprintId } = resolved.value; const examMode: ExamMode = examModeOf(activePlan); const { passages, pool } = loaded;
  const token = createToken();
  /* م6-ب «خريطة المنهج»: في اختبار العبور يوازن السحب حتى تظهر كل وحدة معتمدة من وحدات المستوى ببند واحد على الأقل (العدد والأوزان كما هي)،
     و«ما دُرّس فقط» (unit_scope على الدعوة) يحصر البنود في وحدات دُرّست — وإن ضاق السحب عاد إلى المستوى كاملًا وسُجِّل ذلك على الجلسة */
  const drawOpts = await drawOptsFor(db, activePlan, input.invite, candidate.email);
  /* P68-ب «النموذج المثبَّت»: إن كان للدعوة نموذج حيّ تُؤخذ بنوده كما هي (الورقة نفسها للجميع) — إلا بندًا تدرّب عليه هذا البريد في «مِران»
     فيُستبدل له وحده ببديل من الخليّة نفسها ويُسجَّل على جلسته (substituted) · إن تعذّر النموذج (حُذف/سُحب لتوّه) عاد السحب العشوائي */
  let drawn: ReturnType<typeof drawPlan> = null; let frozenMeta: { code: string; version: number; substituted: string[]; variant?: 'a' | 'b'; twin?: boolean } | null = null;
  if (input.invite?.form_id) { const fz = await frozenDraw(db, input.invite.form_id, pool, token, drawOpts?.exclude, candidate.email); if (fz) { drawn = { codes: fz.codes, short: [] }; frozenMeta = { code: fz.code, version: fz.version, substituted: fz.substituted, ...(fz.twin ? { variant: fz.variant, twin: true } : {}) }; } }
  if (!drawn) drawn = drawPlan(pool, token, activePlan, drawOpts); if (!drawn) return fail('form_unavailable', 503); mark('draw');
  const form = await formFromPool(db, pool, drawn.codes, passages); if (!form) return fail('form_unavailable', 503); mark('form');
  const access = normalizeAccess(input.access); const durationSeconds = accessDuration(activePlan.durationSeconds, access);
  const score = activePlan.probe ? probeScoreFrom(pool, input.probeAnswers) : 0; const startIndex = planStartIndex(activePlan, probeBandIndexOf(score));
  const expiresAt = new Date(Date.now() + durationSeconds * 1000).toISOString();
  const stored = { ...candidate, assignedItemCodes: drawn.codes, assignedDurationSeconds: durationSeconds, questionSource: frozenMeta ? `frozen-${frozenMeta.code}-v${frozenMeta.version}${frozenMeta.twin ? `-${frozenMeta.variant}` : ''}` : `approved-${activePlan.draw}`, publishedFormTitle: `${activePlan.name_ar} (${activePlan.code})`, shortCells: drawn.short, ...(drawn.units ? { unitDraw: drawn.units } : {}), ...(frozenMeta ? { frozenForm: frozenMeta } : {}) };
  /* P100-A3: الأثر بالبريد لا بالرمز — دخل المتقدّم برابط قديم/جماعي ولم يُعرَف رمزه؟ يُربط بمستلم الدعوة ذي البريد نفسه كي لا يضيع «بدأ/أنهى» من القمع */
  let recipientId: string | null = input.invite?.recipient_id || null;
  if (input.invite?.id && !recipientId) { try { const { data: rc } = await db.from('placement_invite_recipients').select('id').eq('invite_id', input.invite.id).ilike('email', candidate.email).limit(1); if (rc?.[0]?.id) recipientId = String(rc[0].id); } catch { recipientId = null; } }
  const { data, error } = await db.from('placement_secure_sessions').insert({
    token_hash: tokenHash(token), candidate: stored, content_version: CONTENT_VERSION, exam_mode: examMode, status: 'active', expires_at: expiresAt, current_level_index: startIndex, start_level_index: startIndex, direction: 'up',
    probe: input.probeAnswers && activePlan.probe ? { score, band_index: startIndex } : null, access, invite_id: input.invite?.id || null, recipient_id: recipientId, user_id: input.userId || null,
    blueprint_id: blueprintId, plan: activePlan, proctor_mode: input.proctorMode || null, /* م8-ب: وضع المراقبة يُثبَّت على الجلسة */ instructions_ack: input.instructionsAck || null, /* م8-ج: إقرار التعليمات */
  }).select('*').single();
  if (error || !data) { console.error('[miaar] session_start_failed', error?.code || '-', error?.message || 'no row');  /* سجلّ Vercel يحمل السبب (بلا بيانات شخصية) — درس حادثة م2-ب */ return fail('session_start_failed', 409); }
  mark('insert');
  if (recipientId) await db.from('placement_invite_recipients').update({ started_at: nowIso() }).eq('id', recipientId).is('started_at', null);  /* P100-A3 */
  return { ok: true, value: { token, session: publicSession(data as SessionRow, [], form) } };
}

export async function loadSession(db: any, token: string, withAnswers = true): Promise<{ session: SessionRow; answers: Answer[] } | null> {
  const { data, error } = await db.from('placement_secure_sessions').select('*').eq('token_hash', tokenHash(token)).maybeSingle();
  if (error || !data) return null;
  if (!withAnswers) return { session: data as SessionRow, answers: [] };  /* «سرعة مِعيار»: تسجيل إجابة لا يحتاج قائمة الإجابات (تُقرأ طازجة عند إغلاق المستوى) */
  const a = await db.from('placement_secure_answers').select('question_id, selected_option_id').eq('session_id', data.id);
  return { session: data as SessionRow, answers: (a.data || []) as Answer[] };
}
async function rebuildForm(db: any, s: SessionRow): Promise<PublicForm | null> {
  const codes = assignedCodes(s); if (!codes.length) return null;
  try { const passages = await loadPassages(db); const pool = await loadApprovedPool(db, passages); return await formFromPool(db, pool, codes, passages); } catch { return null; }
}
async function scoredItems(db: any, s: SessionRow): Promise<{ items: SecureItem[]; stems: Map<string, string>; units: Map<string, string[]> } | null> {
  const codes = assignedCodes(s); if (!codes.length) return null;
  try { const pool = await loadApprovedPool(db); const items = secureItems(pool, codes); if (!items) return null; return { items, stems: new Map(pool.map((i) => [i.code, i.questionText])), units: new Map(pool.filter((i) => i.unitCodes?.length).map((i) => [i.code, i.unitCodes as string[]])) /* م6-ب: المفتاح رمز البند (SecureItem.id = code) */ }; } catch { return null; }
}

export async function resumeSession(db: any, s: SessionRow, answers: Answer[]): Promise<Result<ReturnType<typeof publicSession>>> {
  if (s.status === 'active' && remainingSeconds(s.expires_at) === 0) {
    await db.from('placement_secure_sessions').update({ status: 'expired', finish_reason: 'time', updated_at: nowIso() }).eq('id', s.id); s.status = 'expired'; s.finish_reason = 'time';
  }
  const form = s.status === 'active' ? await rebuildForm(db, s) : null; if (s.status === 'active' && !form) return fail('form_unavailable', 409);  /* بعد الانتهاء لا تُعاد البنود */
  return { ok: true, value: publicSession(s, answers, form) };
}

export async function answerSession(db: any, s: SessionRow, body: Record<string, unknown>, sw?: Stopwatch): Promise<Result<{ decision: string; nextLevel: string | null; direction: 'up' | 'down'; expiresAt: string; remainingSeconds: number }>> {
  if (s.status !== 'active') return fail('session_not_active', 409);
  if (s.finish_reason === 'completed' || s.finish_reason === 'failed') return fail('session_finalized', 409);
  if (remainingSeconds(s.expires_at) === 0) return fail('session_expired', 409);
  const questionId = cleanText(body.questionId, 80); const selected = body.selectedOptionId;
  if (!questionId || typeof selected !== 'string' || selected.length > 12) return fail('invalid_answer', 400);
  const scored = await scoredItems(db, s); if (!scored) return fail('form_unavailable', 409); sw?.mark('pool');
  const item = scored.items.find((i) => i.id === questionId); if (!item) return fail('invalid_question', 404);
  /* م13-ب: mcq وأخواته حرف واحد؛ المطابقة/الترتيب استجابة مركّبة «b-a-d-c» بطول العمود/كلّ القطع */
  if (!isResponseFor(item.type || 'mcq', item.optionIds || ['a', 'b', 'c', 'd', 'e', 'f'], item.leftCount || 0, selected)) return fail('invalid_answer', 400);
  const itemIndex = bankLevelIndex(item.level); if (itemIndex < FLOOR_INDEX || itemIndex !== s.current_level_index) return fail('question_not_current', 403);
  const saved = await db.from('placement_secure_answers').upsert({ session_id: s.id, question_id: questionId, selected_option_id: selected, submitted_at: nowIso() }, { onConflict: 'session_id,question_id' });
  if (saved.error) return fail('answer_save_failed', 500);
  let decision = 'continue'; let nextLevel: string | null = null; let direction = s.direction;
  if (body.finalize === true) {
    const level = levelAtIndex(s.current_level_index); const levelItems = scored.items.filter((i) => i.level === level);
    const fresh = await db.from('placement_secure_answers').select('question_id, selected_option_id').eq('session_id', s.id); if (fresh.error) return fail('answers_load_failed', 500);
    const map = new Map(((fresh.data || []) as Answer[]).map((a) => [a.question_id, a.selected_option_id]));
    if (levelItems.length > 0 && levelItems.every((i) => map.has(i.id))) {
      const correct = levelItems.filter((i) => map.get(i.id) === i.correctOptionId).length; const percent = (correct / levelItems.length) * 100;
      const sp = planFromSession(s.plan);
      const step = sp ? nextStepPlan(sp, { currentIndex: s.current_level_index, startIndex: s.start_level_index, direction: s.direction, hasFloor: hasFloor(scored.items) }, percent)
        : nextStep({ currentIndex: s.current_level_index, startIndex: s.start_level_index, direction: s.direction, mode: s.exam_mode, floor: hasFloor(scored.items) }, percent);
      decision = step.decision; direction = step.direction;
      const patch: Record<string, unknown> = { updated_at: nowIso(), direction: step.direction };
      if (step.decision === 'complete') patch.finish_reason = 'completed';
      else if (step.decision === 'fail') patch.finish_reason = 'failed';
      else { patch.current_level_index = step.nextIndex; patch.finish_reason = null; nextLevel = levelAtIndex(step.nextIndex as number); }
      await db.from('placement_secure_sessions').update(patch).eq('id', s.id);
    }
  }
  return { ok: true, value: { decision, nextLevel, direction, expiresAt: s.expires_at, remainingSeconds: remainingSeconds(s.expires_at) } };
}

/** تسجيل النتيجة في أَثَر مباشرة (ما كانت تفعله مزامنة P7): portal_placements + حدث assessed + مستوى التسجيلات */
export async function recordPlacement(db: any, reportRow: { id: string; submission_id: string | null; test_version: string | null; candidate_email: string; created_at: string; report: Record<string, unknown> }, userId: string | null): Promise<{ placement_id: string | null }> {
  const p = parseMiaarReport(reportRow as any); if (!placementValid(p)) return { placement_id: null };
  const { data: existing } = await db.from('portal_placements').select('id').eq('external_id', String(reportRow.id)).maybeSingle(); if (existing?.id) return { placement_id: existing.id };
  const { data: ins, error } = await db.from('portal_placements').insert({ ...p, user_id: userId }).select('id,user_id').single(); if (error || !ins) return { placement_id: null };
  try {
    const { data: sk } = await db.from('portal_skills').select('id,code').in('code', ['ATH-AR-004', 'ATH-AR-005', 'ATH-AR-006']);
    const codeToId = new Map<string, string>(((sk || []) as any[]).map((x) => [x.code, x.id]));
    await db.from('portal_learning_events').insert({ user_id: ins.user_id || userId || null, email: p.email, verb: 'assessed', object_type: 'placement', object_id: ins.id, skills: evidenceSkills(p, codeToId), context: { source: 'miaar', level: effectiveLevel(p), demonstrated: p.demonstrated_level, percent: p.overall_percent, skills: p.skills, taken_at: p.taken_at, product: MIAAR_NAMES_AR.product } });
    const lv = effectiveLevel(p); if (lv) await db.from('portal_enrollments').update({ placement_level: lv, placement_id: ins.id }).ilike('email', p.email).is('placement_level', null);
  } catch { /* الأحداث والتسجيلات تحسينية — التقرير محفوظ */ }
  return { placement_id: ins.id };
}

export async function finishSession(db: any, s: SessionRow, answers: Answer[], requested: unknown, inviteLabel: string | null): Promise<Result<{ report: Report; access_code: string | null }>> {
  if (s.report) {
    const { data: r } = await db.from('placement_reports').select('access_code').eq('submission_id', s.id).maybeSingle();
    return { ok: true, value: { report: s.report, access_code: r?.access_code || null } };
  }
  const scored = await scoredItems(db, s); if (!scored) return fail('form_unavailable', 409);
  const reason: FinishReason = remainingSeconds(s.expires_at) === 0 ? 'time' : s.finish_reason === 'completed' || s.finish_reason === 'failed' ? s.finish_reason : 'quit';
  void requested;
  const p = plan(s);
  const report = calculateReport({ candidate: s.candidate, examMode: s.exam_mode, startIndex: s.start_level_index, durationSeconds: p.durationSeconds, remainingSeconds: remainingSeconds(s.expires_at), source: `${CONTENT_VERSION}/${p.source}`, title: p.title, access: s.access, inviteLabel, short: p.short }, answers, reason, scored.items, scored.stems);
  const sp = planFromSession(s.plan);
  if (sp) { (report as any).النموذج = { الرمز: sp.code, الاسم: sp.name_ar, النوع: TEST_TYPE_INFO[sp.type].name_ar, السلّم: sp.ladder, طريقة_السحب: sp.draw, المستويات: sp.levels, حد_الاجتياز: sp.cut }; (report as any).نمط_الاختبار = TEST_TYPE_INFO[sp.type].name_ar; const v = levelVerdict(sp, report.مستويات_تفصيلية); if (v) (report as any).اجتياز_المستوى = v; }
  /* م3: سطر الموثوقية — ضوء النموذج الذي خاضه المتقدّم كاملًا (صدقٌ مع المتعلّم؛ لا أرقام) */
  try { const tl = await trustLine(db, [...new Set(scored.items.map((i) => i.level))], sp?.code || null); if (tl) (report as any).الموثوقية = { الضوء: tl.light, النص: tl.text }; } catch { /* لا يوقف النتيجة */ }
  /* م6-ب «خريطة المنهج»: صواب/عدد لكل وحدة مستوى من بنود الجلسة الموسومة (يُقرأ منه «وحدات تحتاج مراجعة» وخريطة حرارة المجموعة) */
  try {
    if (scored.units.size) {
      const sel = new Map(answers.map((a) => [a.question_id, a.selected_option_id]));
      const tally = tallyUnits(scored.items.map((it) => { const picked = sel.get(it.id); return { unitCodes: scored.units.get(it.id) || null, answered: picked != null, correct: picked === it.correctOptionId }; }));
      if (Object.keys(tally).length) (report as any).الوحدات = tally;
      const ud = (s.candidate as any)?.unitDraw; if (ud && typeof ud === 'object') (report as any).نطاق_الوحدات = { محصور: !!ud.scoped, تراجع: Array.isArray(ud.fallback) ? ud.fallback : [], غير_مغطّى: Array.isArray(ud.missing) ? ud.missing : [] };
    }
  } catch { /* لا يوقف النتيجة */ }
  /* م6 «عُبور»: الحكم المركّب لاختبار نهاية المستوى (جزئي حتى يُصدر تصحيح الغرفة) + خطّ العبور */
  let isExit = false;
  try { if (sp) { await attachExit(db, { plan: sp, report: report as any, email: s.candidate.email, inviteId: s.invite_id, sessionId: s.id }); isExit = !!(report as any).exit || !!(report as any).exit_retake; } } catch { /* لا يوقف النتيجة */ }
  let access_code = resultCode(); let inserted: any = null; let perInvite = false; /* P100-ب */
  for (let attempt = 0; attempt < 3 && !inserted; attempt += 1) {
    /* م7: نتائج الخدمة للجهات تُوسم external — لا تدخل في مؤشرات البرامج، وتدخل في السيكومترية */
    let source: 'internal' | 'external' = 'internal'; let integrity_status: 'pending' | null = null;
    if (s.invite_id) { try { const { data: inv } = await db.from('placement_invites').select('service_mode, proctor_mode, purpose').eq('id', s.invite_id).maybeSingle(); if (inv?.service_mode === 'external') source = 'external'; if (PER_INVITE_PURPOSES.has(String(inv?.purpose || ''))) perInvite = true; } catch { source = 'internal'; } }
    /* م8 «شاهِد»: مع الكاميرا يبقى الحكم معلّقًا حتى يوقّعه إنسان — م8-ب: الوضع من الجلسة نفسها (الاختبار الفردي مشمول) */
    if (usesCamera((s as any).proctor_mode)) integrity_status = 'pending';
    const r = await db.from('placement_reports').insert({ submission_id: s.id, test_version: CONTENT_VERSION, candidate_email: s.candidate.email, report, access_code, invite_id: s.invite_id, user_id: s.user_id, source, ...(integrity_status ? { integrity_status } : {}) }).select('id, created_at').single();
    if (r.error) { if (String(r.error.code) === '23505') { access_code = resultCode(); continue; } return fail('report_save_failed', 500); }
    inserted = r.data;
  }
  if (!inserted) return fail('report_save_failed', 500);
  const status = reason === 'time' ? 'expired' : 'completed';
  const closed = await db.from('placement_secure_sessions').update({ status, finish_reason: reason, finished_at: nowIso(), report, updated_at: nowIso() }).eq('id', s.id); if (closed.error) return fail('session_close_failed', 500);
  if (s.recipient_id) await db.from('placement_invite_recipients').update({ report_id: inserted.id }).eq('id', s.recipient_id);
  /* م6: إعادة مهارة استقبالية تُدمج في التقرير الأصلي فور الإنهاء (الإنتاجية تُدمج عند إصدار التصحيح) */
  if ((report as any).exit_retake) { try { await mergeSkillRetake(db, s.id, report as any); } catch { /* تحسيني */ } }
  // موافقة إعادة الاختبار تُستهلك — وتُربط المحاولة بسابقتها (م5-أ: previous_report_id يولّد «تقرير المقارنة» في م5-ب)
  if (!isExit && !perInvite) await db.from('test_retake_approvals').update({ used_at: nowIso() }).ilike('email', s.candidate.email).is('used_at', null);   /* م6: نهاية المستوى لا تستهلك إذن إعادة التسكين */
  /* P100-A1: إنهاء مبكّر → وسم التقرير «غير صالح» (integrity) + إذن إعادة تلقائي واحد فقط لكل بريد (بعد استهلاك الأذونات السابقة أعلاه كي لا يُستهلك فورًا) */
  if (isEarlyFinish(reason, answers.length, isExit)) {
    try {
      const note = `إنهاء مبكّر — ${answers.length} من ${MIN_VALID_ANSWERS} إجابات على الأقل (P100-A1)`;
      (report as any).الصلاحية = { صالحة: false, السبب: 'early_finish', الإجابات: answers.length, الحد_الأدنى: MIN_VALID_ANSWERS };
      await db.from('placement_reports').update({ integrity_status: 'invalid', integrity_note: note, integrity_by: 'system:P100-A1', integrity_at: nowIso(), report }).eq('id', inserted.id);
      await db.from('placement_secure_sessions').update({ report, updated_at: nowIso() }).eq('id', s.id);
      const { data: priorAuto } = await db.from('test_retake_approvals').select('id').ilike('email', s.candidate.email).eq('kind', 'auto_early').limit(1);
      if (!(priorAuto || []).length && !perInvite) {   /* القبلي/البعدي لا يولّد إذن إعادة تسكين */
        const exp = new Date(Date.now() + AUTO_RETAKE_DAYS * 86400000).toISOString();
        await db.from('test_retake_approvals').insert({ email: s.candidate.email, kind: 'auto_early', reason: note, invite_id: s.invite_id, previous_report_id: inserted.id, expires_at: exp });
        (report as any).الصلاحية.إعادة_تلقائية = exp;
        await db.from('placement_reports').update({ report }).eq('id', inserted.id);
      }
    } catch { /* تحسيني — النتيجة محفوظة */ }
  }
  try { const { data: prev } = await db.from('placement_reports').select('id').ilike('candidate_email', s.candidate.email).neq('id', inserted.id).order('created_at', { ascending: false }).limit(1); if (prev?.[0]?.id) await db.from('placement_reports').update({ previous_report_id: prev[0].id }).eq('id', inserted.id); } catch { /* الربط تحسيني */ }
  await recordPlacement(db, { id: inserted.id, submission_id: s.id, test_version: CONTENT_VERSION, candidate_email: s.candidate.email, created_at: inserted.created_at || nowIso(), report }, s.user_id);
  await reweighIfDue(db);   /* م3: الميزان يزن نفسه كل 25 جلسة منتهية — لا يرمي ولا يؤخّر النتيجة إلا ثوانيَ عند الاستحقاق */
  return { ok: true, value: { report, access_code } };
}

/** النتيجة برمزها (صفحة /miaar/result/<code>) — بلا بريد ولا هاتف للعلن؛ الاسم الأول فقط */
export async function resultByCode(db: any, code: string): Promise<{ code: string; name: string; taken_at: string; report: Report } | null> {
  const { data } = await db.from('placement_reports').select('id, candidate_email, created_at, report, access_code, invite_id, integrity_status, integrity_note, integrity_at').eq('access_code', code).maybeSingle();
  if (!data?.report) return null; const r = data.report as Report;
  const name = String((r as any)?.بيانات_المتقدم?.الاسم || '').split(/\s+/)[0] || '—';
  const { بنود_الجلسة: _items, ...rest } = r as any; void _items;  /* بنود الجلسة (الرموز والنصوص) لا تُعرض للعلن */
  const safe = { ...rest, بيانات_المتقدم: { ...(r as any).بيانات_المتقدم, الاسم: name, البريد_الإلكتروني: '—', الهاتف: '—' } } as Report;
  /* م5-أ: شارة الأرشفة وقرار التسكين على البطاقة نفسها (بلا بيانات شخصية) — والتسكين التلقائي الكسول إن حلّت المهلة */
  try { (safe as any).السجلّ = await publicLedgerBadge(db, String(data.id)); } catch { /* البطاقة لا تنتظر السجلّ */ }
  /* م5-ب: إن كانت للمتقدّم محاولة أخرى → زرّ «رحلتك» على البطاقة */
  try { if (await hasJourney(db, data.candidate_email)) (safe as any).السجلّ = { ...((safe as any).السجلّ || {}), رحلة: true }; } catch { /* اختياري */ }
  /* م7: الشهادة تحمل الاسم الكامل (وثيقة) + «بطلب من» الجهة + «بحضور مراقب» — فقط حين يكون الحكم نهائيًا وناجحًا */
  try {
    const ex = (r as any).exit; if (ex && ex.الحالة === 'final' && ex.النتيجة === 'passed') {
      const { serviceFactsForInvite } = await import('./service'); const f = await serviceFactsForInvite(db, data.invite_id || null);
      (safe as any).شهادة = { الاسم_الكامل: String((r as any)?.بيانات_المتقدم?.الاسم || name), خارجي: !!f?.external, بطلب_من: f?.client_name || null, بحضور_مراقب: !!f?.proctor_signed, المراقب: f?.proctor_name || null };
    } else if (data.invite_id) { const { serviceFactsForInvite } = await import('./service'); const f = await serviceFactsForInvite(db, data.invite_id); if (f?.external) (safe as any).شهادة = { خارجي: true, بطلب_من: f.client_name }; }
  } catch { /* اختياري */ }
  /* م6-ج: «جلسة مراجعة» مجدولة لوحدات هذا المتعلّم (بلا بيانات شخصية؛ لا تمسّ الحكم) */
  try { const ex = (safe as any).exit; const codes: string[] = Array.isArray(ex?.وحدات_للمراجعة) ? ex.وحدات_للمراجعة.map((u: any) => String(u.الرمز)) : [];
    if (codes.length && data.invite_id) { const { remedialsForLearner } = await import('./remedial'); const ss = await remedialsForLearner(db, data.invite_id, codes); if (ss.length) (safe as any).exit = { ...ex, جلسة_مراجعة: ss }; } } catch { /* اختياري */ }
  /* م8 «شاهِد»: حكم النزاهة على البطاقة (بلا صور) — «لاغٍ» يحجب الشهادة بصدق */
  try { const { integrityBlock } = await import('./witness'); const nb = integrityBlock(data); if (nb) { (safe as any).نزاهة = nb; if (nb.الحالة === 'invalid' && (safe as any).شهادة) (safe as any).شهادة = { ...(safe as any).شهادة, محجوبة: true }; } } catch { /* اختياري */ }
  /* P39 «إشعارات المتعلّم»: آخر المستجدّات الخاصة بهذه النتيجة (بلا بريد) + هل لهذا المتقدّم اشتراك «نبّهني» فعّال */
  try { const { listNotices, publicNotice } = await import('../portal/notices'); const ns = await listNotices(db, data.candidate_email, { limit: 5, report_id: String(data.id) });
    let sub = false; try { const { data: ps } = await db.from('portal_push_subscriptions').select('id').eq('email', String(data.candidate_email || '').toLowerCase()).eq('active', true).limit(1); sub = Array.isArray(ps) && ps.length > 0; } catch { sub = false; }
    (safe as any).تنبيهات = { القائمة: ns.map(publicNotice), مشترك: sub }; } catch { /* اختياري */ }
  /* م10 «مِران»: إن كانت له خطّة معتمدة → زرّ «ابدأ مِران» على البطاقة (اليوم · ما أُنجز) — بلا بنود هنا */
  try { const { planByReport, currentDay, PLAN_DAYS } = await import('./practice'); const p = await planByReport(db, String(data.id));
    if (p && (p.status === 'approved' || p.status === 'done')) { const cd = currentDay(p.start_date, new Date()); (safe as any).مِران = { النوع: p.kind || 'exit', الحالة: p.status, اليوم: cd.d, انتهت: cd.ended || p.status === 'done', أُنجز: p.days.filter((d) => d.done_at).length, الأيام: PLAN_DAYS, الرابط: `/miaar/practice/${data.access_code}` }; } } catch { /* اختياري */ }
  return { code: data.access_code, name, taken_at: data.created_at, report: safe };
}
export { PASS_PERCENT };
