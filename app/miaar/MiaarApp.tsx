'use client';
// © 2026 Dr. Ahmed Mohamed Abdelaziz Badawi — All rights reserved. See COPYRIGHT.md
/**
 * «مِعيار — من أَثَر» — تجربة المتقدّم كاملة في مكوّن واحد (م1):
 *  المقدّمة (30 لغة — قاموس مِعيار حرفيًا من /miaar/copy/<lang>.json — مقسَّم منذ P40) → التسجيل (+«احتياجاتي») → «مِسبار» (5 بنود تحدّد نقطة البداية)
 *  → الاختبار (قراءة · استماع · قواعد؛ بنود mcq/مصوّرة/صواب-خطأ؛ مؤقّت؛ تأجيل؛ اختصارات) → المراجعة → «بطاقة المستوى» (أستطيع أن… · ميزان الثقة · رمز نتيجة · باركود · طباعة).
 *  التصحيح كله على الخادم (/api/miaar). هوية مِعيار/أَثَر البصرية كما في شاشات مِعيار الأصلية: كحلي #3A1F36 · تركوازي #D4614A · ذهبي #D9A866؛ خطّ الواجهة IBM Plex Sans Arabic وخطّ القراءة Noto Naskh Arabic (next/font في app/layout.tsx — مستضافان ذاتيًا؛ «خطّ أَثَر» 2026-11-17).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lockEngrave } from '../components/AtharBackdrop';
import RateService from '../components/RateService'; /* هـ-1/4 */
import ZoneTape from '../components/ZoneTape'; /* هـ-1/4ب */ /* هوية v1.2: شاشة التقييم ساكنة — لا ورق ولا أفق ولا ستار أثناء الاختبار */
import { qrSvg } from '../../lib/certificates/qr';
import { CAN_DO, LEVELS, SKILLS, FLOOR_LEVEL, FLOOR_INDEX } from '../../lib/miaar/registry';
import { parseRules, countPoints } from '../../lib/miaar/rules'; /* م8-ج */
import type { Level } from '../../lib/miaar/registry';
import { Icon } from '../../lib/ui/icons';
import { GuideButton } from '../components/Guide';
import WayBar from '../components/WayBar'; /* «الطريق» */
import ReadSize from '../components/ReadSize'; /* «خطّ أَثَر»: حجم القراءة */
import { PushOptIn } from '../components/Pwa'; /* P39 «نبّهني» */
import dynamic from 'next/dynamic';
import type { RoomData } from './PerformanceRoom';
const EntryLine = dynamic(() => import('./EntryLine'), { ssr: false, loading: () => <p className="mi-note" style={{ padding: 24 }}>…</p> }); /* P71 «يوم دخلتُ»: تُحمَّل عند الحاجة فقط (MediaRecorder) */
import { entryPromptFor } from '../../lib/first/entry-pure';
import { AUDIO_METER_CSS } from '../components/AudioMeter'; /* P72-أ */
import Witness from './Witness'; /* م8 «شاهِد» */
import { Matcher, Orderer, Cloze, COMPOSITE_CSS, COMP_LABELS_AR, COMP_LABELS_EN } from './Composite'; /* م13-ب: المطابقة والترتيب · م14: الفراغات وتسلسل الصور */
const MIN_VALID_ANSWERS = 8;   /* P100-A1: أقلّ عدد إجابات لنتيجة صالحة — يطابق lib/miaar/engine.ts */
const COMPOSITE = new Set(['matching', 'ordering', 'cloze_bank', 'picture_sequence']);
import type { WitnessApi, WitnessCfg } from './Witness';
import InviteWelcome from './InviteWelcome';
import type { InvitePreview } from '../../lib/miaar/welcome';
const PerformanceRoom = dynamic(() => import('./PerformanceRoom'), { ssr: false, loading: () => <p className="mi-note" style={{ padding: 24 }}>…</p> }); /* م4-ب: غرفة الأداء تُحمَّل عند الحاجة */
const ProductiveBlock = dynamic(() => import('./ProductiveBlock'), { ssr: false }); /* كتلة «المهارات الإنتاجية» — فقط حين تحملها البطاقة (ميزانية P40) */

type Copy = Record<string, Record<string, Record<string, string>>> & { langs?: { id: string; name: string; find: string }[]; native?: { value: string; labels: Record<string, string> }[] };
type Q = { id: string; level: string; skill: string; type: string; passageId: string | null; questionText: string; options: { id: string; text: string; image?: string | null; alt?: string | null }[]; stimulus: { image: string | null; alt: string | null } | null; left?: { id: string; text: string; image?: string | null; alt?: string | null }[] };
type Player = { speeds: number[]; replays: number; twice?: boolean };
type P = { id: string; level: string; skill: string; title: string; text: string; audioUrl: string | null; player?: Player };
type Session = { plan?: { code: string; name_ar: string; name_en: string; type: string; ladder: string; levels: string[]; cut: number; floor: boolean } | null; examMode: 'comprehensive' | 'adaptive'; currentLevel: string; currentLevelIndex: number; startLevelIndex: number; direction: 'up' | 'down'; status: string; finishReason: string | null; expiresAt: string; remainingSeconds: number; durationSeconds: number; access: any; answers: Record<string, string>; form: { questions: Q[]; passages: P[] } | null; paper?: 'a' | 'b' | null /* P68-ب-2 «الجلوس بالألوان» */ };
type Invite = { code: string; kind: 'group' | 'personal'; label_ar: string; lang: string; exam_mode: 'adaptive' | 'comprehensive'; purpose: string | null; expires_at: string | null; recipient: { id: string; email: string; name: string | null; used: boolean } | null;
  witness?: WitnessCfg | null; /* م8-ب: المراقبة صفة لكل دعوة */
  exit?: { level: string; minutes: number; counts: Record<string, number>; opens_at: string | null; official_ar: string; official_en: string; retake_skill?: string | null; witness?: WitnessCfg | null; client_name?: string | null; needs_pin?: boolean; identity_mode?: 'email' | 'email_id' } | null /* م6 · م7 */ };
type Step = 'loading' | 'intro' | 'register' | 'rules' | 'probe' | 'test' | 'review' | 'entry' | 'result' | 'blocked'; /* P71: entry = «يوم دخلتُ» بين الإرسال والنتيجة */ /* م8-ج: rules = تعليمات الاختبار والإقرار */
type Props = { inviteCode?: string | null; inviteToken?: string | null; resultCode?: string | null; fontClass?: string };

const RTL = new Set(['ar', 'ur', 'fa', 'ps', 'ku']);
const AR_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و']; const EN_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const PURPOSE = [['دراسة', 'study'], ['عمل', 'work'], ['سفر', 'travel'], ['شخصي', 'personal'], ['أخرى', 'other']] as const;
/* نقش QR توضيحي ثابت للشهادة في الطيّة (ليس رمزًا حقيقيًا) */
const QR_DEMO = ['111111101011001111111','100000100110101000001','101110101101101011101','101110100010101011101','101110101111001011101','100000101001001000001','111111101010101111111','000000000111000000000','110101111001011011010','010010001110100101001','101101110011011010110','011000011100100100011','110111101011011011101','000000001100100100001','111111100111011010110','100000101001100101001','101110101111011011111','101110100100100100010','101110101011011110101','100000100110100001100','111111101001011011010'];
const SAMPLES: Record<Level, string> = { A1: 'أنا من الولايات المتحدة الأمريكية.', A2: 'أريد تذكرة إلى جدة يوم الخميس، من فضلك.', B1: 'سافرت إلى القاهرة في الصيف الماضي، وكانت الرحلة مفيدة.', B2: 'قد يكون التأخير بسبب الزحام، وقد يكون بسبب عطل في القطار.', C1: 'لم يكن الإشكال في قلة الوقت، بل في أن الخطة لم تُراجَع قبل الاجتماع.', C2: 'قال إن الأمر بخير، غير أن طريقة كلامه أوحت بغير ذلك.' };
/** نصوص م1 الجديدة (عربية/إنجليزية؛ بقية اللغات تأخذ الإنجليزية) */
const X: Record<string, { ar: string; en: string }> = {
  product: { ar: 'مِعيار — من أَثَر', en: 'Mi’yar — by Athar' }, athar: { ar: 'بوّابة أَثَر', en: 'Athar gateway' }, back_home: { ar: 'إلى أَثَر', en: 'Athar home' },
  invite_for: { ar: 'دعوة', en: 'Invitation' }, invite_bad: { ar: 'هذه الدعوة غير صالحة أو انتهت أو استُهلكت. تواصل مع الجهة التي أرسلتها.', en: 'This invitation is invalid, expired or already used. Contact the organisation that sent it.' },
  access_k: { ar: 'احتياجاتي', en: 'My needs' }, access_h: { ar: 'تُطلب بلا إثبات وتُسجَّل في التقرير بسطر محايد.', en: 'Requested without proof; noted neutrally in the report.' },
  access_time: { ar: 'وقت إضافي', en: 'Extra time' }, access_none: { ar: 'بلا', en: 'None' }, access_simple: { ar: 'تعليمات أبسط', en: 'Simpler instructions' }, access_contrast: { ar: 'تباين عالٍ', en: 'High contrast' }, access_large: { ar: 'خطّ أكبر', en: 'Larger text' },
  probe_k: { ar: 'مِسبار', en: 'Probe' }, probe_h: { ar: 'خمسة بنود في دقيقتين تحدّد من أين يبدأ اختبارك.', en: 'Five items in two minutes decide where your test begins.' },
  probe_q: { ar: 'البند {n} من 5', en: 'Item {n} of 5' }, probe_done: { ar: 'سيبدأ اختبارك من مستوى {level} ويتفرّع صعودًا أو نزولًا بحسب إجاباتك.', en: 'Your test will start at level {level} and move up or down with your answers.' },
  probe_start: { ar: 'ابدأ الاختبار', en: 'Start the test' }, probe_skip: { ar: 'تخطَّ المِسبار (يبدأ من A1)', en: 'Skip the probe (start at A1)' },
  level_passed: { ar: 'اجتزت {level} — ننتقل إلى {next}', en: 'You passed {level} — moving to {next}' }, level_down: { ar: 'لم تكتمل {level} — نقيس {next} لنثبّت مستواك', en: '{level} not yet complete — measuring {next} to confirm your level' },
  level_finished: { ar: 'انتهى الاختبار — راجع إجاباتك ثم أكّد النتيجة', en: 'The test is over — review your answers, then confirm' },
  card_k: { ar: 'بطاقة المستوى', en: 'Level card' }, card_entry: { ar: 'مستوى الالتحاق المقترح', en: 'Suggested entry level' }, card_demo: { ar: 'المستوى المثبت', en: 'Demonstrated level' },
  can_do: { ar: 'أستطيع أن…', en: 'I can…' }, next_steps: { ar: 'خطوتي التالية', en: 'My next step' }, conf: { ar: 'ميزان الثقة', en: 'Confidence' },
  conf_high: { ar: 'مؤكَّد', en: 'Confirmed' }, conf_medium: { ar: 'محتمل', en: 'Likely' }, conf_border: { ar: 'على الحدّ — يلزم قرار بشري', en: 'Borderline — a human decision follows' },
  step_programs: { ar: 'برامج العربية في أَثَر عند مستواك', en: 'Athar Arabic programmes at your level' }, step_keep: { ar: 'احتفظ برمز نتيجتك — به تعود إليها وتتحقّق منها الجهة', en: 'Keep your result code — it reopens and verifies your result' },
  step_weak: { ar: 'ركّز على أضعف مهارة أربعة أسابيع ثم أعد التقييم', en: 'Work on your weakest skill for four weeks, then reassess' },
  result_code: { ar: 'رمز النتيجة', en: 'Result code' }, copy_link: { ar: 'نسخ الرابط', en: 'Copy link' }, copied: { ar: 'نُسخ', en: 'Copied' }, nature: { ar: 'توصية تسكين مبدئية — لا شهادة إتقان', en: 'Preliminary placement recommendation — not a proficiency certificate' },
  not_found: { ar: 'لا نتيجة بهذا الرمز.', en: 'No result with this code.' },
  /* م6 «عُبور» */
  invite_not_open: { ar: 'لم تُفتح نافذة هذا الاختبار بعد. عُد في الموعد المحدّد من جهتك.', en: 'This examination window has not opened yet. Come back at the time set by your institution.' },
  exit_taken: { ar: 'سبق أن أدّيت اختبار نهاية المستوى بهذه الدعوة — النتيجة في بطاقتك.', en: 'You have already sat the level exit examination on this invitation — see your result card.' },
  /* م7 «عُبور للجهات» */
  svc_client: { ar: 'بطلب من', en: 'Requested by' }, svc_consent: { ar: 'ستُشارك نتيجتك (الحكم والدرجات) مع الجهة الطالبة المذكورة؛ البنود والمفاتيح لا تُشارك مع أحد.', en: 'Your result (verdict and scores) will be shared with the requesting institution named above; items and keys are never shared.' },
  svc_pin: { ar: 'رمز القاعة', en: 'Room code' }, svc_pin_hint: { ar: 'يعلنه المراقب في القاعة — لا يبدأ الاختبار بدونه', en: 'Announced by the proctor in the room — the test will not start without it' },
  svc_pin_required: { ar: 'أدخل رمز القاعة الذي أعلنه المراقب.', en: 'Enter the room code announced by the proctor.' }, svc_pin_wrong: { ar: 'رمز القاعة غير صحيح.', en: 'Wrong room code.' },
  wit_city: { ar: 'مدينتك (اختياري — تظهر للمراقب فقط)', en: 'Your city (optional — shown to the proctor only)' },
  svc_id: { ar: 'رقم الهوية / رقم الطالب', en: 'ID / student number' }, svc_id_required: { ar: 'الجهة الطالبة تشترط رقم الهوية أو رقم الطالب.', en: 'The requesting institution requires an ID or student number.' },
  wit_wait: { ar: 'للبدء: شغّل الكاميرا ووافق على المراقبة المصوَّرة', en: 'To start: enable the camera and consent to photo proctoring' }, wit_consent_wait: { ar: 'للبدء: أكّد الموافقة على المراقبة المصوَّرة', en: 'To start: confirm your consent to photo proctoring' }, wit_id_wait: { ar: 'للبدء: التقط لقطة الهوية', en: 'To start: capture the identity snapshot' },
  wit_strip: { ar: 'سجلّ النزاهة', en: 'Integrity record' }, wit_pending: { ar: 'يُراجَع بشريًّا أثناء التصحيح — لا حكم آلي', en: 'Reviewed by a human during rating — no automated verdict' }, wit_clear: { ar: 'سليم — أُدّي تحت مراقبة مصوَّرة', en: 'Clear — taken under photo proctoring' }, wit_note: { ar: 'ملاحظة مُسجَّلة', en: 'A note was recorded' }, wit_invalid: { ar: 'لاغٍ — أُبطلت هذه المحاولة بقرار بشري؛ الشهادة محجوبة. يمكن طلب إعادة من الجهة/المعهد.', en: 'Annulled by human decision; the certificate is withheld. A retake may be requested.' },
  svc_continue: { ar: 'أكمل في أَثَر — برامج المستوى التالي', en: 'Continue at Athar — next-level programmes' }, svc_next: { ar: 'توصية المستوى التالي', en: 'Next level recommendation' },
  exit_title: { ar: 'اختبار نهاية المستوى — معياري (CEFR)', en: 'Level Exit Examination (CEFR-aligned)' },
  /* م8-ج: تعليمات الاختبار والإقرار */
  rules_k: { ar: 'الخطوة الأخيرة قبل البدء', en: 'Last step before you start' }, rules_h: { ar: 'تعليمات الاختبار وإقرار الممتحن', en: 'Exam instructions & candidate declaration' },
  rules_lead: { ar: 'اقرأ التعليمات حتى نهايتها، ثم أكّد إقرارك. لن تُفتح الجلسة قبل ذلك.', en: 'Read the instructions to the end, then confirm your declaration. The session will not open before that.' },
  rules_card: { ar: 'بطاقة اختبارك', en: 'Your exam card' }, rules_exam: { ar: 'الاختبار', en: 'Exam' }, rules_time: { ar: 'الوقت', en: 'Time' }, rules_min: { ar: '{n} دقيقة', en: '{n} minutes' }, rules_time_adaptive: { ar: 'حسب تقدّمك (≈ 25–40 دقيقة)', en: 'Depends on your progress (≈ 25–40 min)' },
  rules_sections: { ar: 'الأقسام', en: 'Sections' }, rules_mode: { ar: 'المراقبة', en: 'Proctoring' }, rules_mode_room: { ar: 'قاعة بمراقب — بلا كاميرا؛ تُسجَّل مغادرة الشاشة فقط', en: 'Proctored room — no camera; only leaving the screen is recorded' },
  rules_mode_camera: { ar: 'قاعة + شاهِد — لقطات صغيرة من الكاميرا كل نحو {n} ثانية، لا فيديو ولا صوت', en: 'Room + witness — small camera snapshots about every {n} s; no video, no audio' },
  rules_mode_remote: { ar: 'عن بُعد — لقطات + لقطة هوية + ملء الشاشة إلزامي', en: 'Remote — snapshots + identity snapshot + mandatory full screen' },
  rules_meta: { ar: 'الإصدار {v} · {n} نقطة · قراءة ≈ دقيقتين', en: 'Version {v} · {n} points · ≈ 2 min read' },
  rules_progress: { ar: 'قرأت {p}%', en: 'Read {p}%' }, rules_read_hint: { ar: 'مرّر حتى نهاية التعليمات لتفعيل الإقرار.', en: 'Scroll to the end of the instructions to enable the declaration.' },
  rules_agree: { ar: 'قرأتُ التعليمات وفهمتها، وأتعهّد بأداء الاختبار بنفسي وبأمانة.', en: 'I have read and understood the instructions, and I undertake to take the exam by myself and honestly.' },
  rules_go: { ar: 'أقرّ وأبدأ الاختبار', en: 'I agree — start the exam' }, rules_listen: { ar: 'اقرأها لي', en: 'Read it to me' }, rules_stop: { ar: 'إيقاف القراءة', en: 'Stop reading' },
  rules_changed: { ar: 'حُدّثت التعليمات للتوّ — اقرأ النسخة الجديدة وأكّد إقرارك.', en: 'The instructions were just updated — read the new version and confirm again.' },
  rules_required: { ar: 'يلزم الإقرار بالتعليمات قبل البدء.', en: 'You must accept the instructions before starting.' }, rules_loading: { ar: 'تُحمَّل التعليمات…', en: 'Loading instructions…' },
  rules_signed: { ar: 'سيُثبَّت إقرارك (الإصدار {v}) على جلستك بالوقت.', en: 'Your declaration (version {v}) will be recorded on your session with a timestamp.' },
  exit_level: { ar: 'المستوى', en: 'Level' }, exit_min: { ar: 'دقيقة', en: 'min' }, exit_items: { ar: 'بندًا', en: 'items' }, exit_tasks: { ar: 'مهمة', en: 'tasks' },
  exit_spec: { ar: 'جدول المواصفات', en: 'Specification' }, exit_rule: { ar: 'الاجتياز: الكلّي 60% فأكثر ولا مهارة دون 50% · استقبالي 60% · كتابة 20% · تحدّث 20%', en: 'Pass: overall 60%+ and no skill below 50% · receptive 60% · writing 20% · speaking 20%' },
  exit_retake_of: { ar: 'إعادة مهارة واحدة', en: 'Single-skill retake' },
  exit_total: { ar: 'النتيجة الكلّية', en: 'Overall' }, exit_grade: { ar: 'التقدير', en: 'Grade' }, exit_cert: { ar: 'شهادة اجتياز المستوى', en: 'Certificate of level completion' },
  exit_pending: { ar: 'النتيجة الكلّية تُعلن بعد تصحيح الكتابة والتحدّث — ستجدها هنا بالرمز نفسه.', en: 'The overall result appears after writing and speaking are rated — same code, same page.' },
  exit_cond: { ar: 'اجتياز مشروط: تُعاد مهارة واحدة فقط خلال 14 يومًا بدعوة شخصية من جهتك.', en: 'Conditional pass: one skill only is retaken within 14 days via a personal invitation from your institution.' },
  exit_fail: { ar: 'لم يُجتز بعد — يمكن إعادة الاختبار كاملًا بعد 7 أيام بقرار من جهتك.', en: 'Not yet passed — the full examination may be retaken after 7 days by your institution’s decision.' },
  exit_skills: { ar: { listening: 'الاستماع', reading: 'القراءة', grammar_vocab: 'المفردات والتراكيب', writing: 'الكتابة', speaking: 'التحدّث' } as any, en: { listening: 'Listening', reading: 'Reading', grammar_vocab: 'Use of language', writing: 'Writing', speaking: 'Speaking' } as any }, loading: { ar: 'جارٍ التحميل…', en: 'Loading…' }, replays_left: { ar: 'إعادات متبقية: {n}', en: 'Replays left: {n}' },
  pre_a1: { ar: 'بداية الطريق — يبدأ من أول A1', en: 'Starting out — begins at the very start of A1' },
  floor_level: { ar: 'ما قبل A1', en: 'Pre-A1' }, level_floor: { ar: 'لم تكتمل A1 — بضعة أسئلة أبسط بالصور لنعرف نقطة بدايتك', en: 'A1 not yet complete — a few simpler picture questions to find your starting point' },
  speed: { ar: 'السرعة', en: 'Speed' }, twice: { ar: 'يُقرأ المقطع مرتين', en: 'The clip is read twice' }, floor_verdict: { ar: 'نقطة البداية داخل A1', en: 'Starting point within A1' },
  tfng_a: { ar: 'صواب', en: 'True' }, tfng_b: { ar: 'خطأ', en: 'False' }, tfng_c: { ar: 'غير مذكور', en: 'Not given' }, pick_picture: { ar: 'اختر الصورة', en: 'Choose the picture' },
  simple_test: { ar: 'اقرأ أو استمع، ثم اختر إجابة واحدة. الزرّ الكبير ينقلك إلى السؤال التالي.', en: 'Read or listen, then choose one answer. The big button moves to the next question.' },
};

const fill = (s: string, vars: Record<string, string | number> = {}) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
/** م2-ب: المِسبار متجدّد — نرسل ما رآه هذا المتصفح مؤخرًا ليستبعده الخادم، ونحفظ ما وصل */
async function fetchProbe(): Promise<any | null> {
  let seen: string[] = []; try { seen = JSON.parse(localStorage.getItem('miaar-probe-seen') || '[]'); } catch { /* */ }
  const r = await fetch(`/api/miaar?probe=1${seen.length ? `&seen=${encodeURIComponent(seen.slice(-25).join(','))}` : ''}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
  if (r?.ok && Array.isArray(r.items)) { try { localStorage.setItem('miaar-probe-seen', JSON.stringify([...seen, ...r.items.map((i: any) => i.id)].slice(-25))); } catch { /* */ } }
  return r;
}
type Door = { code: string; name_ar: string; name_en: string; description_ar: string; type: string; door: string; minutes: number; items: number; levels: string[]; probe: boolean; cut: number };
const DEFAULT_DOORS: Door[] = [
  { code: 'SYS-PLACEMENT', name_ar: 'تحديد المستوى (تكيفي)', name_en: 'Placement — adaptive', description_ar: '', type: 'placement', door: 'adaptive', minutes: 50, items: 50, levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], probe: true, cut: 60 },
  { code: 'SYS-COMPREHENSIVE', name_ar: 'الاختبار الشامل', name_en: 'Comprehensive', description_ar: '', type: 'comprehensive', door: 'comprehensive', minutes: 50, items: 50, levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], probe: false, cut: 60 },
];
function readLang(fallback: string) { try { const v = localStorage.getItem('athar-page-lang'); if (v) return v; } catch { /* */ } return fallback; }
/* خِفّة مِعيار (P40): القاموس مقسَّم — فهرس صغير /miaar/copy/index.json + ملف لكل لغة /miaar/copy/<code>.json؛ لا يُحمَّل إلا en (الاحتياطي) ولغة الزائر، وتُجلب أي لغة أخرى عند اختيارها فقط (كان الملف الموحّد 139 KB مضغوطة لكل زيارة). */
type CopyIndex = { codes: string[]; langs: Copy['langs']; native: Copy['native'] };
const copyFiles: Record<string, Promise<Record<string, Record<string, string>> | null>> = {};
let copyIndex: Promise<CopyIndex | null> | null = null;
/* hotfix3: 'no-cache' لا 'force-cache' — المتصفح كان يحتفظ بقاموس قديم بعد كل تحديث فتظهر مفاتيح خام (tickerK…)؛ no-cache يعيد التحقق بـ ETag (رخيص) ويضمن أحدث نص */
function fetchCopyLang(code: string) { if (!copyFiles[code]) copyFiles[code] = fetch(`/miaar/copy/${encodeURIComponent(code)}.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null); return copyFiles[code]; }
async function loadCopy(base: Copy | null, codes: string[]): Promise<Copy | null> {
  if (!copyIndex) copyIndex = fetch('/miaar/copy/index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const idx = await copyIndex; if (!idx) return null;
  const out: Copy = base ? { ...base } : ({ langs: idx.langs, native: idx.native } as Copy);
  for (const code of Array.from(new Set(codes))) {
    if (!idx.codes.includes(code) || out.intro?.[code]) continue;
    const f = await fetchCopyLang(code); if (!f) continue;
    for (const sec of Object.keys(f)) out[sec] = { ...(out[sec] || {}), [code]: f[sec] };
  }
  return out;
}
async function copyHas(code: string) { const idx = await copyIndex; return !!idx?.codes.includes(code); }

export default function MiaarApp({ inviteCode = null, inviteToken = null, resultCode = null, fontClass = '' }: Props) {
  const [copy, setCopy] = useState<Copy | null>(null);
  const [lang, setLangState] = useState('en');
  const [step, setStep] = useState<Step>('loading');
  const [invite, setInvite] = useState<Invite | null>(null); const [inviteErr, setInviteErr] = useState<false | string>(false); const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [examMode, setExamMode] = useState<'comprehensive' | 'adaptive'>('adaptive'); const [blueprint, setBlueprint] = useState<string | null>(null); const [doors, setDoors] = useState<Door[]>(DEFAULT_DOORS);
  const [cand, setCand] = useState({ name: '', email: '', phone: '', nativeLanguage: '', studiedBefore: null as boolean | null, purpose: '', idNumber: '', city: '' });
  const [pin, setPin] = useState(''); /* م7: رمز القاعة */
  /* م8 «شاهِد»: جاهزية الكاميرا والموافقة قبل البدء · واجهة الشاهد (ملء الشاشة · علامات الأقسام) */
  const [wit, setWit] = useState<{ ready: boolean; consent: boolean; identity: boolean; error: string | null }>({ ready: true, consent: true, identity: false, error: null }); const witApi = useRef<WitnessApi | null>(null);
  /* م8-ب: المراقبة صفة لكل اختبار — الدعوة إن حدّدت، وإلا الافتراضي العام الذي يعلنه الخادم */
  const [defaultWit, setDefaultWit] = useState<WitnessCfg | null>(null);
  /* م8-ج: تعليمات الاختبار — تُجلب عند التسجيل، تُقرأ حتى النهاية، ثم إقرار يُرسل مع البدء */
  const [rules, setRules] = useState<{ version: number; ar: string; en: string } | null>(null); const [rulesRead, setRulesRead] = useState(false); const [rulesAgree, setRulesAgree] = useState(false); const [reading, setReading] = useState(false); const [previewRules, setPreviewRules] = useState(false); const [readPct, setReadPct] = useState(0); const rulesBox = useRef<HTMLDivElement | null>(null);
  const loadRules = useCallback(() => fetch('/api/miaar?rules=1', { cache: 'no-store' }).then((r) => r.json()).then((j) => { if (j?.ok && j.rules) setRules(j.rules); }).catch(() => null), []);
  useEffect(() => { if ((step === 'register' || step === 'rules') && !rules) void loadRules(); }, [step, rules, loadRules]);
  const ackRef = useRef<{ version: number; lang: 'ar' | 'en'; accepted: true } | null>(null); /* يُثبَّت عند نقرة «أقرّ وأبدأ» ويُرسل مع start (من المسبار أو مباشرة) */
  useEffect(() => { if (step === 'register' || step === 'intro') { setRulesRead(false); setRulesAgree(false); setReadPct(0); ackRef.current = null; } if (step !== 'rules' && reading) { try { window.speechSynthesis?.cancel(); } catch { /* */ } setReading(false); } }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (step !== 'rules' || !rules) return; const el = rulesBox.current; if (!el) return; const check = () => { const max = el.scrollHeight - el.clientHeight; const p = max <= 8 ? 100 : Math.min(100, Math.round((el.scrollTop / max) * 100)); setReadPct(p); if (p >= 97) setRulesRead(true); }; check(); el.addEventListener('scroll', check, { passive: true }); const id = window.setTimeout(check, 400); return () => { el.removeEventListener('scroll', check); window.clearTimeout(id); }; }, [step, rules, lang]);
  function toggleRead() { try { const ss = window.speechSynthesis; if (!ss) return; if (reading) { ss.cancel(); setReading(false); return; } const text = (lang === 'ar' ? rules?.ar : rules?.en) || ''; const u = new SpeechSynthesisUtterance(text.replace(/^## /gm, '').replace(/^- /gm, '')); u.lang = lang === 'ar' ? 'ar-SA' : 'en-GB'; u.rate = 0.95; u.onend = () => setReading(false); u.onerror = () => setReading(false); ss.cancel(); ss.speak(u); setReading(true); } catch { setReading(false); } } const witCfg: WitnessCfg | null = invite?.witness ?? invite?.exit?.witness ?? defaultWit;
  const onWitSetup = useCallback((s: { ready: boolean; consent: boolean; identity: boolean; error: string | null }) => setWit(s), []); const regWit = useCallback((api: WitnessApi) => { witApi.current = api; }, []);
  const [access, setAccess] = useState({ time: 1 as 1 | 1.25 | 1.5, simple: false, contrast: false, large: false });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [probe, setProbe] = useState<{ id: string; level: Level; skill: string; prompt: string; options: { id: string; text: string }[] }[]>([]); const [probeAns, setProbeAns] = useState<Record<string, string>>({}); const [probeIdx, setProbeIdx] = useState(0); const [probeDone, setProbeDone] = useState(false);
  const [session, setSession] = useState<Session | null>(null); const [answers, setAnswers] = useState<Record<string, string>>({}); const [deferred, setDeferred] = useState<Set<string>>(new Set());
  const [qIdx, setQIdx] = useState(0); const [remaining, setRemaining] = useState(0); const [toast, setToast] = useState(''); const [showEnd, setShowEnd] = useState(false);
  const [report, setReport] = useState<any>(null); const [code, setCode] = useState<string | null>(null); const [resultName, setResultName] = useState(''); const [copied, setCopied] = useState(false);
  const langPicked = useRef(false);

  const dir = RTL.has(lang) ? 'rtl' : 'ltr';
  const [fewGuard, setFewGuard] = useState(false);   /* P100-A1 */
  const t = useCallback((sec: string, key: string, vars?: Record<string, string | number>) => { const s = copy?.[sec]; const v = s?.[lang]?.[key] ?? s?.en?.[key] ?? key; return vars ? fill(v, vars) : v; }, [copy, lang]);
  const x = useCallback((key: string, vars?: Record<string, string | number>) => { const v = (lang === 'ar' ? X[key]?.ar : X[key]?.en) || key; return vars ? fill(v, vars) : v; }, [lang]);
  const setLang = (v: string) => { langPicked.current = true; setLangState(v); try { localStorage.setItem('athar-page-lang', v); } catch { /* */ } void loadCopy(copy, [v]).then((c) => { if (c) setCopy(c); }); };
  const letters = lang === 'ar' ? AR_LETTERS : EN_LETTERS;

  // ---- تحميل القاموس · الدعوة · النتيجة برمزها · استئناف جلسة
  useEffect(() => { (async () => {
    const navLang = typeof navigator !== 'undefined' ? navigator.language.slice(0, 2) : 'en';
    await loadCopy(null, []); /* الفهرس أولًا */
    let initialLang = readLang((await copyHas(navLang)) ? navLang : 'en');
    /* P95: ?lang=fr في الرابط يسبق كلّ شيء (المحفوظ · لغة الدعوة · المتصفّح) — روابط /france و«دليل المشارك» تمرّره */
    const urlLang = typeof window !== 'undefined' ? (new URLSearchParams(window.location.search).get('lang') || '').toLowerCase().slice(0, 3) : '';
    if (urlLang && (await copyHas(urlLang))) { initialLang = urlLang; langPicked.current = true; try { localStorage.setItem('athar-page-lang', urlLang); } catch { /* خاص */ } }
    /* م3-د (خِفّة): العربية مكتملة المفاتيح (361/361) فلا يُحمَّل الاحتياطي en إلا لغير العربية — طلب أقل وبايتات أقل على /miaar */
    let c = await loadCopy(null, initialLang === 'ar' ? ['ar'] : ['en', initialLang]); if (!c) { setErr('copy'); return; } setCopy(c);
    if (resultCode) {
      const r = await fetch(`/api/miaar?result=${encodeURIComponent(resultCode)}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
      if (r?.ok) { setReport(r.report); setCode(r.code); setResultName(r.name); setStep('result'); } else { setStep('blocked'); setErr('not_found'); }
      setLangState(initialLang); return;
    }
    if (inviteCode) {
      const r = await fetch(`/api/miaar?invite=${encodeURIComponent(inviteCode)}${inviteToken ? `&t=${encodeURIComponent(inviteToken)}` : ''}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
      if (r?.ok) { setInvite(r.invite); setExamMode(r.invite.exam_mode); if (!langPicked.current && (await copyHas(r.invite.lang))) { initialLang = r.invite.lang; c = (await loadCopy(c, [initialLang])) || c; setCopy(c); } if (r.invite.recipient) setCand((v) => ({ ...v, email: r.invite.recipient.email, name: r.invite.recipient.name || v.name })); }
      else {
        if (r?.error === 'invite_not_open') { /* بطاقة الترحيب قبل الموعد — بلغة الدعوة */
          setInviteErr('not_open'); setPreview(r.preview || null); const pl = r.preview?.lang;
          if (pl && !langPicked.current && (await copyHas(pl))) { initialLang = pl; c = (await loadCopy(c, [initialLang])) || c; setCopy(c); }
        } else setInviteErr('bad');
        setLangState(initialLang); setStep('blocked'); return;
      }
    }
    setLangState(initialLang);
    /* م8-ج: ?preview=rules → معاينة صفحة التعليمات كما يراها الممتحن (من محرِّر الطاقم) بلا جلسة — قبل الاستئناف */
    if (typeof window !== 'undefined' && /(?:\?|&)preview=rules(?:&|$)/.test(window.location.search)) { setPreviewRules(true); setStep('rules'); return; }
    const s = await fetch('/api/miaar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'resume' }), cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (s?.ok && s.session) {
      if (s.session.status === 'active' && s.session.form) { if (s.witness) setDefaultWit(s.witness); setSession(s.session); setAnswers(s.session.answers || {}); setStep('test'); return; }
      if (s.session.status !== 'active') { const f = await post({ action: 'finish', reason: 'quit' }); if (f?.ok) { setReport(f.report); setCode(f.access_code); setStep('result'); return; } }
    }
    setStep('intro');
  })(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (typeof document !== 'undefined') { document.documentElement.lang = lang; document.documentElement.dir = dir; } }, [lang, dir]);

  async function post(body: any) { return fetch('/api/miaar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }).then((r) => r.json()).catch(() => null); }

  // ---- المؤقّت
  useEffect(() => { try { lockEngrave(step === 'test'); } catch { /* ignore */ } return () => { try { lockEngrave(false); } catch { /* ignore */ } }; }, [step]);
  useEffect(() => {
    if (step !== 'test' || !session) return; const end = new Date(session.expiresAt).getTime();
    const tick = () => { const left = Math.max(0, Math.floor((end - Date.now()) / 1000)); setRemaining(left); if (left === 0) { void doFinish('time'); } };
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, session?.expiresAt]);
  const alerted = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (step !== 'test') return; const m = Math.ceil(remaining / 60); const say = (k: string, vars?: any) => { if (alerted.current.has(k)) return; alerted.current.add(k); setToast(t('test', k, vars)); setTimeout(() => setToast(''), 6000); };
    if (remaining > 0 && m === 15) say('m15'); if (m === 10) say('m10'); if (m === 5) say('m5'); if (m === 2) say('m2'); if (m === 1 && remaining > 0) say('last');
  }, [remaining, step, t]);

  // ---- التسجيل → مِسبار
  async function submitRegister(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (witCfg?.camera && (!wit.ready || !wit.consent)) { setErr(x(wit.ready ? 'wit_wait' : witCfg?.identity && !wit.identity ? 'wit_id_wait' : 'wit_wait')); return; }
    if (cand.name.trim().length < 2) { setErr(t('register', 'nameErr')); return; } if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cand.email)) { setErr(t('register', 'emailErr')); return; }
    setStep('rules'); window.scrollTo({ top: 0 }); /* م8-ج: التعليمات والإقرار قبل أي جلسة */
  }
  /* بعد الإقرار: ملء الشاشة (إيماءة المستخدم) ثم المسبار أو البدء المباشر كما كان */
  async function afterRules() {
    if (!rules || !rulesRead || !rulesAgree) { setErr(x('rules_required')); return; } setErr(''); ackRef.current = { version: rules.version, lang: lang === 'ar' ? 'ar' : 'en', accepted: true }; /* النصّ يُعرض بالعربية أو الإنجليزية فقط */
    if (witCfg?.fullscreen) witApi.current?.enterFullscreen();  /* يجب أن يسبق أي await (إيماءة المستخدم) */
    if (probe.length > 0 && Object.keys(probeAns).length >= probe.length) { await startTest(true); return; }  /* حلقات الختم أُكملت على الصفحة الأولى */
    if (door && !door.probe) { await startTest(false); return; }  /* م2-ب: باب بلا مِسبار (شامل · قصير · اجتياز مستوى) → البدء مباشرة */
    setBusy(true); const r = await fetchProbe(); setBusy(false);
    if (!r?.ok) { setErr(t('register', 'errNet')); return; } setProbe(r.items); setProbeAns({}); setProbeIdx(0); setProbeDone(false); setStep('probe');
  }
  async function startTest(withProbe: boolean) {
    setBusy(true); setErr('');
    const r = await post({ action: 'start', instructions_ack: ackRef.current, candidate: cand, examMode, blueprint: invite ? undefined : blueprint || undefined, probeAnswers: withProbe ? probeAns : null, access: access.time !== 1 || access.simple || access.contrast || access.large ? access : null, invite: invite ? { code: invite.code, t: inviteToken || undefined, pin: pin || undefined } : undefined });
    setBusy(false);
    if (!r?.ok && (r?.error === 'instructions_required' || r?.error === 'instructions_changed')) { setRules(null); setRulesAgree(false); setRulesRead(false); ackRef.current = null; await loadRules(); setStep('rules'); setErr(x(r.error === 'instructions_changed' ? 'rules_changed' : 'rules_required')); return; }
    if (!r?.ok && (r?.error === 'invite_pin_required' || r?.error === 'invite_pin_wrong' || r?.error === 'invite_id_required')) { setErr(x(r.error === 'invite_pin_required' ? 'svc_pin_required' : r.error === 'invite_pin_wrong' ? 'svc_pin_wrong' : 'svc_id_required')); return; }
    if (!r?.ok) { const k = r?.error === 'retake_not_allowed' ? 'errRetake' : r?.error === 'exit_already_taken' ? 'exit_taken' : r?.error === 'retake_check_failed' ? 'errCheck' : r?.error === 'session_start_failed' || r?.error === 'session_exists' ? 'errSession' : r?.error === 'invite_not_open' ? 'not_open' : r?.error?.startsWith?.('invite_') ? 'invite' : 'errGeneric'; setErr(k === 'invite' ? x('invite_bad') : k === 'not_open' ? x('invite_not_open') : k === 'exit_taken' ? x('exit_taken') : t('register', k)); if (k === 'errRetake' || k === 'invite' || k === 'exit_taken' || k === 'not_open') setStep('register'); return; }
    alerted.current = new Set(); setSession(r.session); setAnswers({}); setDeferred(new Set()); setQIdx(0); setStep('test');
  }

  // ---- الاختبار
  const levelQs = useMemo(() => session?.form ? session.form.questions.filter((q) => q.level === session.currentLevel) : [], [session]);
  const current = levelQs[qIdx] || null;
  const passage = current?.passageId ? session?.form?.passages.find((p) => p.id === current.passageId) || null : null;
  const answeredInLevel = levelQs.filter((q) => answers[q.id]).length;
  async function choose(optionId: string) {
    if (!current || busy) return; setAnswers((a) => ({ ...a, [current.id]: optionId }));
    const r = await post({ action: 'answer', questionId: current.id, selectedOptionId: optionId, finalize: false });
    if (r && !r.ok && (r.error === 'session_expired' || r.error === 'invalid_session')) { setStep('review'); }
  }
  async function next() {
    if (!current) return;
    const unanswered = levelQs.findIndex((q, i) => i !== qIdx && !answers[q.id]);
    if (!answers[current.id]) { if (unanswered >= 0) { setQIdx(unanswered); } return; }
    if (unanswered >= 0) { setQIdx(unanswered > qIdx ? unanswered : unanswered); return; }
    // كل بنود المستوى مُجابة → طلب التقدّم من الخادم
    setBusy(true); const r = await post({ action: 'answer', questionId: current.id, selectedOptionId: answers[current.id], finalize: true }); setBusy(false);
    if (!r?.ok) { if (r?.error === 'session_finalized' || r?.error === 'session_expired') setStep('review'); return; }
    if (r.decision === 'advance' || r.decision === 'descend') {
      setToast(x(r.decision === 'advance' ? 'level_passed' : 'level_down', { level: session!.currentLevel, next: r.nextLevel })); setTimeout(() => setToast(''), 5000);
      setSession((s) => s ? { ...s, currentLevel: r.nextLevel, currentLevelIndex: LEVELS.indexOf(r.nextLevel), direction: r.direction } : s); setQIdx(0);
    } else if (r.decision === 'floor') {
      setToast(x('level_floor')); setTimeout(() => setToast(''), 7000);
      setSession((s) => s ? { ...s, currentLevel: FLOOR_LEVEL, currentLevelIndex: FLOOR_INDEX, direction: r.direction } : s); setQIdx(0);
    } else if (r.decision === 'complete' || r.decision === 'fail') { setSession((s) => s ? { ...s, finishReason: r.decision === 'complete' ? 'completed' : 'failed' } : s); setToast(x('level_finished')); setTimeout(() => setToast(''), 5000); setStep('review'); }
  }
  /* م4-ب «غرفة الأداء»: بعد البطاقة — ندخل الغرفة (idempotent) فإن وُجدت مهام معتمدة بمستوى المتقدّم عُرضت الدعوة */
  const [room, setRoom] = useState<RoomData | null>(null); const [roomOpen, setRoomOpen] = useState(false); const roomAsked = useRef(false);
  useEffect(() => {
    if (step !== 'result' || !report || roomAsked.current) return; roomAsked.current = true;
    (async () => { const r = await post({ action: 'room_enter' }); if (r?.ok && r.room?.tasks?.length) { setRoom(r.room); if (r.room.productive) setReport((p: any) => ({ ...p, المهارات_الإنتاجية: r.room.productive })); } })();
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [step, report]);
  const roomPending = !!room && room.tasks.some((t) => !room.done.includes(t.skill) && !room.skipped.includes(t.skill));
  const onRoomUpdate = (productive: any, r: RoomData) => { setRoom(r); if (productive) setReport((p: any) => ({ ...p, المهارات_الإنتاجية: productive })); };
  async function doFinish(reason: 'quit' | 'time') {
    if (busy && reason === 'quit') return; setBusy(true); const r = await post({ action: 'finish', reason }); setBusy(false);
    if (r?.ok) { setReport(r.report); setCode(r.access_code); setStep('entry'); /* P71: سطر الدخول أولًا — ثم النتيجة؛ التجاوز بزرّ واحد */ } else setErr(t('register', 'errNet'));
  }
  useEffect(() => {
    if (step !== 'test') return;
    const onKey = (e: KeyboardEvent) => { const tgt = e.target as HTMLElement; if (tgt && ['INPUT', 'TEXTAREA', 'SELECT'].includes(tgt.tagName)) return; const n = Number(e.key); if (current && COMPOSITE.has(current.type)) return; if (n >= 1 && n <= 6 && current && current.options[n - 1]) { void choose(current.options[n - 1].id); } else if (e.key === 'Enter') { void next(); } else if (e.key.toLowerCase() === 'd' && current) { setDeferred((d) => { const c = new Set(d); c.has(current.id) ? c.delete(current.id) : c.add(current.id); return c; }); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, current, answers, qIdx]);

  const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const skillName = (k: string, short = false) => t('test', short ? ({ grammar_vocab: 'gShort', reading: 'rShort', listening: 'lShort' } as any)[k] || k : ({ grammar_vocab: 'grammar', reading: 'read', listening: 'listen' } as any)[k] || k);
  const optionText = (q: Q, o: Q['options'][number]) => q.type === 'true_false_notgiven' ? x(`tfng_${o.id}`) : o.text;
  const site = typeof window !== 'undefined' ? window.location.origin : '';
  const cls = `mi ${fontClass}${access.contrast ? ' mi-contrast' : ''}${access.large ? ' mi-large' : ''}`;

  // ---- حلقات الختم (مِسبار على الصفحة الأولى — كما في مِعيار الأصلي)
  const [ringsOn, setRingsOn] = useState(false); const [asked, setAsked] = useState(false); const [door, setDoor] = useState<Door | null>(null); const [band, setBand] = useState<{ score: number; band: string } | null>(null); const [sampleAns, setSampleAns] = useState<number | null>(null);
  const ringItem = ringsOn && !probeDone ? probe[probeIdx] || null : null;
  /* V3 «واجهة الوعد الواحد»: شريط الأثر · الختم الناطق · مشهد ثلاثي الأبعاد (ميل مع المؤشر + قلب الشهادة إلى منصة الحلقات) · «دلّني» · بطاقات CEFR المنقلبة — كلها تحترم prefers-reduced-motion */
  const [reduced, setReduced] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 }); const [marker, setMarker] = useState(0); const [flipLv, setFlipLv] = useState<Level | null>(null);
  const [guideGoal, setGuideGoal] = useState<'know' | 'org' | 'level' | 'quick' | null>(null); const [guideTime, setGuideTime] = useState<'25' | '50' | '10' | null>(null); const [inviteIn, setInviteIn] = useState('');
  const onSceneMove = (e: React.MouseEvent<HTMLDivElement>) => { if (reduced) return; const r = e.currentTarget.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width - 0.5; const py = (e.clientY - r.top) / r.height - 0.5; setTilt({ rx: Math.round(-py * 10 * 10) / 10, ry: Math.round(px * 12 * 10) / 10 }); };
  useEffect(() => { if (step !== 'intro' || reduced || band || ringsOn) return; const id = setInterval(() => setMarker((m) => (m + 1) % 6), 1400); return () => clearInterval(id); }, [step, reduced, band, ringsOn]);
  /* م8-ب: من وصل إلى التسجيل دون المرور بالمقدّمة (رابط باب مباشر) يعرف وضع المراقبة قبل أن يملأ بياناته */
  useEffect(() => { if (step !== 'register' || witCfg || invite) return; fetch('/api/miaar?witness=1', { cache: 'no-store' }).then((r) => r.json()).then((j) => { if (j?.ok && j.witness) setDefaultWit(j.witness); }).catch(() => null); }, [step, witCfg, invite]);
  /* م3-د (خِفّة): الأبواب والنبض في طلب واحد ?intro=1 بدل طلبين */
  useEffect(() => { if (step !== 'intro') return; fetch('/api/miaar?intro=1', { cache: 'no-store' }).then((r) => r.json()).then((j) => { if (j?.ok && Array.isArray(j.doors) && j.doors.length) setDoors(j.doors); if (j?.ok && j.pulse) setPulse(j.pulse); if (j?.ok && j.witness) setDefaultWit(j.witness); }).catch(() => { /* الأبواب الافتراضية والشريط يكتفي بعباراته */ }); }, [step]);
  const recDoor: Door | null = (() => { if (!doors.length) return null; const by = (f: (d: Door) => boolean) => doors.find(f) || null; const adaptive = by((d) => d.type === 'placement' || d.door === 'adaptive'); const comp = by((d) => d.code === 'SYS-COMPREHENSIVE' || d.type === 'comprehensive'); const short = by((d) => d.type === 'short'); const level = by((d) => d.type === 'level');
    if (guideGoal === 'level' && level) return level; if (guideGoal === 'quick' || guideTime === '10') return short || adaptive || doors[0]; if (guideGoal === 'org' || guideTime === '50') return comp || adaptive || doors[0]; return adaptive || doors[0]; })();
  function startNow() { if (invite) { setStep('register'); return; } const d = door || recDoor; if (d) { setDoor(d); setExamMode(d.door === 'adaptive' ? 'adaptive' : 'comprehensive'); setBlueprint(d.code); } setStep('register'); }
  const [pulse, setPulse] = useState<{ now: number | null; today: number | null; week: number | null; month: number | null; recent: { level: string; lang: string | null; minutes: number }[]; growth?: number | null } | null>(null); const [tickerPaused, setTickerPaused] = useState(false);
  const [sealVoice, setSealVoice] = useState(false); const sealAudio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => { if (typeof window === 'undefined') return; const mq = window.matchMedia('(prefers-reduced-motion: reduce)'); setReduced(mq.matches); const on = () => setReduced(mq.matches); mq.addEventListener?.('change', on); setSealVoice(localStorage.getItem('miaar-seal-voice') === '1'); return () => mq.removeEventListener?.('change', on); }, []);
  const splitHead = (h: string) => { const bar = h.indexOf('|'); if (bar > 0) return [h.slice(0, bar), h.slice(bar + 1)]; const i = h.indexOf('؟') >= 0 ? h.indexOf('؟') + 1 : h.indexOf('?') >= 0 ? h.indexOf('?') + 1 : -1; return i > 0 ? [h.slice(0, i), h.slice(i).trim()] : [h, '']; };
  const ago = (m: number) => m < 60 ? t('intro', 'agoMin', { n: m }) : m < 1440 ? t('intro', 'agoHour', { n: Math.round(m / 60) }) : t('intro', 'agoDay', { n: Math.round(m / 1440) });
  const nativeLabel = (v: string | null) => { if (!v) return null; const n = (copy?.native || []).find((x) => x.value === v); return n ? n.labels[lang] || n.labels.en || v : null; };
  const tickerItems = (() => { const out: string[] = []; if (pulse) { if (pulse.now) out.push(t('intro', 'tickerNow', { n: pulse.now })); if (pulse.today) out.push(t('intro', 'tickerToday', { n: pulse.today })); if (pulse.growth) out.push(lang === 'ar' ? `${pulse.growth} متقدّمًا أظهروا نموّهم بين اختبارين (ختم النموّ)` : `${pulse.growth} candidates chose to show their growth between two sittings`); pulse.recent.slice(0, 5).forEach((r) => { const l = nativeLabel(r.lang); out.push(l ? t('intro', 'tickerProved', { when: ago(r.minutes), lang: l, level: r.level }) : t('intro', 'tickerProvedNoLang', { when: ago(r.minutes), level: r.level })); }); if (pulse.week) out.push(t('intro', 'tickerWeek', { n: pulse.week })); } for (let i = 1; i <= 5; i++) { const k = `ticker${i}`; const v = t('intro', k); if (v !== k) out.splice(Math.min(out.length, i * 2 - 1), 0, v); } return out; })();
  const sealLine = !ringsOn ? t('intro', 'seal0') : ringItem ? t('intro', `sealR${probeIdx + 1}`, { level: ringItem.level }) : band ? t('intro', 'sealDone', { band: band.band }) : t('intro', 'sealWait');
  const sealClip = !ringsOn ? 'seal-0' : ringItem ? `seal-r${probeIdx + 1}` : band ? `seal-done-${band.band}` : '';
  useEffect(() => { if (!sealVoice || lang !== 'ar' || !sealClip || !ringsOn) return; try { sealAudio.current?.pause(); const a = new Audio(`/miaar/audio/${sealClip}.mp3`); sealAudio.current = a; void a.play().catch(() => { /* المتصفح منع التشغيل */ }); } catch { /* لا صوت */ } }, [sealClip, sealVoice, lang, ringsOn]);
  const toggleSealVoice = () => { const v = !sealVoice; setSealVoice(v); try { localStorage.setItem('miaar-seal-voice', v ? '1' : '0'); } catch { /* خاص */ } if (!v) sealAudio.current?.pause(); };
  const ringsDone = probe.length > 0 && Object.keys(probeAns).length >= probe.length;
  async function beginRings() {
    if (ringsOn) return;
    let items = probe;
    if (!items.length) { const r = await fetchProbe(); if (!r?.ok) { setErr(t('register', 'errNet')); return; } items = r.items; setProbe(items); }
    setProbeAns({}); setProbeIdx(0); setProbeDone(false); setRingsOn(true);
  }
  function answerRing(optionId: string) {
    if (!ringItem) return; const nextAns = { ...probeAns, [ringItem.id]: optionId }; setProbeAns(nextAns);
    if (probeIdx < probe.length - 1) setProbeIdx(probeIdx + 1); else { setProbeDone(true); void post({ action: 'probe_band', probeAnswers: nextAns }).then((r) => { if (r?.ok) setBand({ score: r.score, band: r.band }); }); }
  }
  function askEnter() { if (invite) { setStep('register'); return; } setAsked(true); void fetch('/api/miaar?doors=1', { cache: 'no-store' }).then((r) => r.json()).then((j) => { if (j?.ok && Array.isArray(j.doors) && j.doors.length) setDoors(j.doors); }).catch(() => { /* الأبواب الافتراضية */ }); setTimeout(() => document.getElementById('mi-doors')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }
  function chooseDoor(d: Door) { setDoor(d); setSampleAns(null); setExamMode(d.door === 'adaptive' ? 'adaptive' : 'comprehensive'); setBlueprint(d.code); setTimeout(() => document.getElementById('mi-go')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }
  const ringSkill = (k: string) => t('intro', ({ vocab: 'skVocab', structures: 'skStruct', linking: 'skRead', meaning: 'skUnderstand', argument: 'skInfer' } as any)[k] || 'skVocab');
  const ringSizes = ['88%', '62%', '36%', '76%', '50%'];
  const cefr = (lv: Level) => (lang === 'ar' ? CEFR_AR : CEFR_EN)[lv];
  const bandOf = (lv: Level) => lv.startsWith('A') ? 'basic' : lv.startsWith('B') ? 'independent' : 'proficient';
  const bandName = (b: string) => (lang === 'ar' ? BANDS_AR : BANDS_EN)[b];

  // ================= العرض =================
  /* «الطريق» داخل مِعيار: رجوع بين الخطوات (التسجيل → المقدّمة · المِسبار → التسجيل)، ويُخفى أثناء الاختبار نفسه حتى لا يغادر المتقدّم بسهو */
  const wayLang: 'ar' | 'en' = lang === 'ar' ? 'ar' : 'en';
  const stepLabel: Record<string, { ar: string; en: string }> = { register: { ar: 'التسجيل', en: 'Registration' }, probe: { ar: 'المِسبار', en: 'Probe' }, review: { ar: 'المراجعة', en: 'Review' }, result: { ar: 'النتيجة', en: 'Result' }, room: { ar: 'غرفة الأداء', en: 'Performance room' } };
  const stepBack = step === 'register' ? () => { setErr(''); setStep('intro'); } : step === 'rules' ? () => { setErr(''); setStep('register'); } : step === 'probe' ? () => { setErr(''); setStep('rules'); } : step === 'result' ? () => { window.location.href = '/miaar'; } : null;
  const Header = ({ admin = false }: { admin?: boolean }) => (
    <div className="mi-top"><header className="mi-head">
      <div className="mi-brandside">
        <a className="mi-brand" href="/" title={x('back_home')}>أَثَر{lang !== 'ar' && <em>{t('intro', 'brand')}</em>}<small>{t('intro', 'brandSub')}</small></a>
        <a className="mi-mark" href="/miaar">مِعيار{lang !== 'ar' && <small>{t('intro', 'mark')}</small>}</a>
      </div>
      <div className="mi-left">
        <GuideButton lang={lang === 'ar' ? 'ar' : 'en'} compact />
        {admin && <a className="mi-admin" href="/admin/miaar">إدارة مِعيار</a>}
        <LangPicker copy={copy} lang={lang} onPick={setLang} label={t('intro', 'pageLang')} search={t('intro', 'langSearch')} none={t('intro', 'langNone')} />
        <ReadSize label={lang === 'ar' ? 'حجم القراءة' : 'Text size'} />
      </div>
    </header>
      <WayBar lang={wayLang} onBack={stepBack} extra={stepLabel[step] ? [stepLabel[step][wayLang]] : undefined} lock={step === 'test' || step === 'review'} />
    </div>
  );
  const Hero = ({ kicker, title, lead, children }: { kicker: string; title: string; lead?: string; children?: React.ReactNode }) => (
    <section className="mi-band"><p className="mi-kicker gold">{kicker}</p><h1>{title}</h1>{lead && <p className="mi-lead">{lead}</p>}{children}</section>
  );
  const Foot = () => <footer className="mi-foot">© 2026 {x('product')} · {x('athar')} · <a href="/accessibility">{lang === 'ar' ? 'الوصولية' : 'Accessibility'}</a></footer>;

  if (step === 'loading' || !copy) return <main className={cls} dir={dir}><style dangerouslySetInnerHTML={{ __html: CSS }} /><div className="mi-wrap"><p className="mi-muted" role="status">{err === 'copy' ? 'تعذّر تحميل مِعيار — أعد تحميل الصفحة.' : x('loading')}</p></div></main>;
  if (step === 'blocked') return <main className={cls} dir={dir}><style dangerouslySetInnerHTML={{ __html: CSS }} /><Header /><Hero kicker={x('product')} title={x('invite_for')} /><div className="mi-wrap">{inviteErr === 'not_open' && preview ? <InviteWelcome preview={preview} lang={lang} /> : <section className="mi-card"><p className="mi-err" role="alert">{inviteErr === 'not_open' ? x('invite_not_open') : inviteErr ? x('invite_bad') : x('not_found')}</p><a className="mi-btn ghost" href="/miaar">{x('product')}</a></section>}</div><Foot /></main>;

  const sampleQ = EXAMS[(door ? door.door : examMode) === 'adaptive' ? 'adaptive' : 'comprehensive'];
  const doorName = (d: Door) => d.door === 'adaptive' && d.type === 'placement' ? t('intro', 'adap') : d.door === 'comprehensive' && d.code === 'SYS-COMPREHENSIVE' ? t('intro', 'comp') : lang === 'ar' ? d.name_ar : d.name_en || d.name_ar;
  const doorSub = (d: Door) => d.door === 'adaptive' && d.type === 'placement' ? t('intro', 'adapS') : d.door === 'comprehensive' && d.code === 'SYS-COMPREHENSIVE' ? t('intro', 'compS') : (d.description_ar || d.name_en);
  return <main className={cls} dir={dir}><style dangerouslySetInnerHTML={{ __html: CSS }} />
    {witCfg && (step === 'probe' || step === 'test' || step === 'review' || (step === 'result' && roomOpen && room)) && <Witness cfg={witCfg} phase="active" ar={lang === 'ar'} post={post} register={regWit} section={step === 'result' ? 'room' : step} />}
    {witCfg && step === 'result' && !(roomOpen && room) && <Witness cfg={witCfg} phase="done" ar={lang === 'ar'} post={post} />}
    {step !== 'result' && <Header admin={step === 'intro'} />}
    {toast && <div className="mi-toast" role="status" data-testid="mi-toast">{toast}</div>}

    {step === 'intro' && <>
      {/* هـ-1/4د: «حزام أَثَر» بدل شريط النبض المحلّي — الحركة نفسها، وأخبار البوّابة كلّها (نبض مِعيار يأتي ضمن منطقة مِعيار) */}
      <ZoneTape />

      {/* ===== V3 «واجهة الوعد الواحد» — الطيّة ===== */}
      <section className="mi-v3hero" data-testid="mi-intro">
        <div className="mi-v3copy">
          {invite && <div className="mi-invite" data-testid="mi-invite"><b>{x('invite_for')}:</b> {invite.label_ar} · {invite.exit ? x('exit_title') : t('intro', invite.exam_mode === 'adaptive' ? 'adap' : 'comp')}</div>}
                          {invite?.exit && <ExitInviteCard ex={invite.exit} x={x} ar={lang === 'ar'} />}
          <p className="mi-v3pill"><i aria-hidden="true" />{t('intro', 'v3pill')}</p>
          <h1 data-testid="mi-flash">{(() => { const [a, b] = splitHead(t('intro', 'v3h1')); return <>{a}<br />{b && <em>{b}</em>}</>; })()}</h1>
          <p className="mi-v3lead">{t('intro', 'v3lead')}</p>
          <ul className="mi-v3bul">{[1, 2, 3].map((i) => <li key={i}><i aria-hidden="true">✓</i>{t('intro', `v3b${i}`)}</li>)}</ul>
          <div className="mi-v3cta">
            <button type="button" className="mi-go" onClick={startNow} data-testid="mi-start"><Icon name="play" />{recDoor && recDoor.code !== 'SYS-PLACEMENT' ? t('intro', 'v3ctaDoor', { door: doorName(recDoor) }) : t('intro', 'v3cta')}</button>
            <button type="button" className="mi-v3link" onClick={() => { void beginRings(); document.getElementById('mi-scene')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }} data-testid="mi-rings-link">{t('intro', 'v3rings')}</button>
          </div>
          {pulse && pulse.month ? <p className="mi-v3proof" data-testid="mi-proof"><span className="mi-v3av" aria-hidden="true"><i /><i /><i /><i /></span>{t('intro', 'v3proof', { n: pulse.month.toLocaleString('en-US') })}{pulse.recent[0] ? ` · ${t('intro', 'v3last', { when: ago(pulse.recent[0].minutes), level: pulse.recent[0].level })}` : ''}</p> : null}
          <div className="mi-v3stats" data-testid="mi-stats">
            {(() => { const d = door || recDoor; const adaptive = !d || d.type === 'placement' || d.door === 'adaptive'; const mins = d ? d.minutes : 50; const items = d ? d.items : 50; return <>
              <div><b>{adaptive ? `≤${mins}` : `≈${mins}`}</b><span>{t('intro', adaptive ? 'v3stMin' : 'v3stMinX')}</span></div>
              <div><b>{adaptive ? `≤${items}` : items}</b><span>{t('intro', adaptive ? 'v3stItems' : 'v3stItemsX')}</span></div>
              <div><b>{d && d.levels.length < 6 ? d.levels.length : 6}</b><span>{t('intro', 'v3stLevels')}</span></div>
              <div><b>3</b><span>{t('intro', 'v3stSkills')}</span></div></>; })()}
          </div>
        </div>

        {/* المشهد ثلاثي الأبعاد: شهادة تميل مع المؤشر، وختم «تحدّي الدقيقتين»، وشريط A1→C2 بمؤشر «أنت هنا» */}
        <div className="mi-v3vis" id="mi-scene">
          <div className={`mi-scene${reduced ? ' flat' : ''}${ringsOn ? ' live' : ''}`} onMouseMove={onSceneMove} onMouseLeave={() => setTilt({ rx: 0, ry: 0 })} style={{ ['--rx' as any]: `${tilt.rx}deg`, ['--ry' as any]: `${tilt.ry}deg` }}>
            <div className={`mi-flip${ringsOn ? ' on' : ''}`}>
              <div className="mi-face mi-cert" aria-hidden={ringsOn}>
                <span className="mi-certk">{t('intro', 'v3certK')}<em>{t('intro', 'v3certDemo')}</em></span>
                <h3>{t('intro', 'v3certT')}</h3>
                <p className="mi-certwho">{t('intro', 'v3certName')} · 2026-11-01 · ML-7K2Q-9MX4</p>
                <div className="mi-certlvl"><div className="mi-certbig"><b>B2</b></div>
                  <div className="mi-certsk">{([['grammar', 78], ['read', 70], ['listen', 64]] as const).map(([k, v]) => <div key={k}><span>{t('test', k)}</span><span className="mi-certbar"><i style={{ width: `${v}%` }} /></span></div>)}</div></div>
                <div className="mi-certfoot"><span>{t('intro', 'v3certFoot')}</span><svg className="mi-qr" viewBox="0 0 21 21" aria-hidden="true">{QR_DEMO.map((row, y) => row.split('').map((c, x) => c === '1' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null))}</svg></div>
              </div>
              <div className="mi-face mi-stage mi-stagecard" aria-hidden={!ringsOn}>
                <div className="mi-stagehead"><span className="mi-dots" aria-hidden="true"><i /><i /><i className="on" /></span><span className="mi-now">الآن في أَثَر <i /></span>{lang === 'ar' && <button type="button" className={`mi-sealvoice${sealVoice ? ' on' : ''}`} aria-pressed={sealVoice} onClick={toggleSealVoice} title={sealVoice ? t('intro', 'sealVoiceOn') : t('intro', 'sealVoiceOff')} data-testid="mi-seal-voice"><Icon name="play" /><span className="mi-sr">{sealVoice ? t('intro', 'sealVoiceOn') : t('intro', 'sealVoiceOff')}</span></button>}</div>
                <p key={sealClip || 'wait'} className={`mi-bubble${reduced ? '' : ' pop'}`} role="status" aria-live="polite" data-testid="mi-bubble">{sealLine}</p>
                {ringItem && <div style={{ width: '100%' }}>
                  <span className="mi-skill">{ringSkill(ringItem.skill)} · {t('intro', 'voiceN', { n: probeIdx + 1, skill: ringSkill(ringItem.skill), level: ringItem.level })}</span>
                  <div className="mi-arab stage" dir="rtl" lang="ar"><p className="mi-q"><span className="mi-lv">{ringItem.level}</span>{ringItem.prompt}</p>
                    <div className="mi-opts-arab">{ringItem.options.map((o) => <button key={o.id} type="button" lang="ar" dir="rtl" onClick={() => answerRing(o.id)} data-testid="mi-ring-opt">{o.text}</button>)}</div></div>
                </div>}
                {ringsOn && probeDone && <div className="mi-teaser" data-testid="mi-teaser">
                  <span>{t('intro', 'teaserK')}</span>
                  <b>{band ? band.band : '…'}</b>
                  <p>{band ? `${t('gate', 'score', { n: band.score })} · ${t('gate', `note${band.band}`)}` : t('gate', 'indicator')}</p>
                  <button type="button" className="mi-go small" onClick={startNow} data-testid="mi-teaser-cta"><Icon name="next" />{t('intro', 'teaserCta')}</button>
                </div>}
                {err && <p className="mi-err" role="alert">{err}</p>}
              </div>
            </div>
            <div className="mi-sealwrap">
              <div className="mi-seal">
                <i className="mi-ring" style={{ width: '100%', height: '100%', borderColor: '#D4614A' }} /><i className="mi-ring" style={{ width: '74%', height: '74%', borderColor: '#3F7F79' }} /><i className="mi-ring" style={{ width: '48%', height: '48%', borderColor: '#D4614A' }} />
                {Object.keys(probeAns).map((_, i) => <i key={i} className="mi-ring gold" style={{ width: ringSizes[i % ringSizes.length], height: ringSizes[i % ringSizes.length] }} />)}
                <button type="button" className="mi-core" onClick={() => void beginRings()} style={{ fontSize: 13 }} data-testid="mi-core">{ringsDone ? '✓' : <>{t('intro', 'v3sealT')}</>}</button>
              </div>
              <small>{ringsOn && !ringsDone ? t('intro', 'sealCap') : t('intro', 'v3sealS')}</small>
            </div>
          </div>
          <div className="mi-scale v3" role="list" aria-label={t('intro', 'scaleK')} data-testid="mi-scale">{LEVELS.map((l, i) => { const on = band ? band.band === l : ringItem ? ringItem.level === l : marker === i; const done = ringItem ? i < LEVELS.indexOf(ringItem.level as Level) : false; return <span key={l} role="listitem" className={`mi-sc${on ? ' on' : ''}${done ? ' done' : ''}`}>{l}{band && band.band === l && <em>▲ {t('intro', 'v3here')}</em>}</span>; })}</div>
        </div>
      </section>

      {/* ===== كيف يعمل ===== */}
      <section className="mi-v3sec" id="mi-how"><p className="mi-kicker gold">{t('intro', 'v3howK')}</p><h2>{t('intro', 'v3howH')}</h2>
        <div className="mi-v3steps">{[1, 2, 3].map((i) => <article key={i} className="mi-v3step"><b>{i}</b><h3>{t('intro', `v3s${i}`)}</h3><p>{t('intro', `v3s${i}p`)}</p></article>)}</div>
      </section>

      {/* ===== الأبواب + «دلّني» ===== */}
      {!invite && <section className="mi-v3sec" id="mi-doors"><p className="mi-kicker gold">{t('intro', 'v3doorsK')}</p><h2>{t('intro', 'v3doorsH')}</h2>
        <div className="mi-guide" data-testid="mi-guide">
          <span className="mi-gq">{t('intro', 'v3gGoal')}</span>
          {(['know', 'org', 'level', 'quick'] as const).map((g) => <button key={g} type="button" className={`mi-gopt${guideGoal === g ? ' on' : ''}`} aria-pressed={guideGoal === g} onClick={() => setGuideGoal(guideGoal === g ? null : g)} data-testid={`mi-guide-${g}`}>{t('intro', `v3g${g[0].toUpperCase()}${g.slice(1)}`)}</button>)}
          <span className="mi-gq">{t('intro', 'v3gTime')}</span>
          {(['25', '50', '10'] as const).map((g) => <button key={g} type="button" className={`mi-gopt${guideTime === g ? ' on' : ''}`} aria-pressed={guideTime === g} onClick={() => setGuideTime(guideTime === g ? null : g)}>{t('intro', `v3gT${g}`)}</button>)}
          {recDoor && <span className="mi-gres" data-testid="mi-guide-res">→ {t('intro', 'v3gRes', { door: doorName(recDoor) })}</span>}
        </div>
        <div className="mi-doors v3">
          {doors.map((d, i) => <button key={d.code} type="button" className={`mi-door${recDoor?.code === d.code ? ' rec' : ''}`} aria-pressed={door?.code === d.code} onClick={() => chooseDoor(d)} data-testid={doors.findIndex((x) => x.door === d.door) === i ? `mi-door-${d.door}` : `mi-door-${d.door}-${d.code}`} data-code={d.code}>
            <i className="mi-dic" aria-hidden="true">{d.type === 'placement' || d.door === 'adaptive' ? '◎' : d.type === 'short' ? '⚡' : d.type === 'level' ? '✓' : d.type === 'custom' ? '✉' : '▦'}</i>
            <strong>{doorName(d)}{recDoor?.code === d.code && <em className="mi-tag">{t('intro', 'v3rec')}</em>}</strong>
            <small>{d.levels.length === 1 ? d.levels[0] : `${d.levels[0]}→${d.levels[d.levels.length - 1]}`} · {d.items} {t('intro', 'v3unit')} · ≈{d.minutes} {t('intro', 'v3min')}{d.probe ? ` · ${t('intro', 'v3probe')}` : ''}</small>
            <span>{doorSub(d)}</span>
            <span className="mi-dbtn">{door?.code === d.code ? '✓ ' + t('intro', 'v3chosen') : t('intro', 'v3doorGo')}</span>
          </button>)}
          {!doors.some((d) => d.type === 'level') && <div className="mi-door-x"><i className="mi-dic" aria-hidden="true">✓</i><strong>{t('intro', 'v3lvT')}</strong><div className="mi-chips" aria-hidden="true">{LEVELS.map((l) => <span key={l}>{l}</span>)}</div><span>{t('intro', 'v3lvP')}</span></div>}
          <form className="mi-door-x org" onSubmit={(e) => { e.preventDefault(); const c = inviteIn.trim().toUpperCase().replace(/[^A-Z0-9-]/g, ''); if (c) window.location.href = `/miaar/d/${encodeURIComponent(c)}`; }} data-testid="mi-door-org">
            <i className="mi-dic" aria-hidden="true">✉</i><strong>{t('intro', 'v3orgT')}</strong><small>{t('intro', 'v3orgM')}</small><span>{t('intro', 'v3orgP')}</span>
            <div className="mi-code"><input value={inviteIn} onChange={(e) => setInviteIn(e.target.value)} placeholder={t("intro", "v3codePh")} aria-label={t("intro", "v3codePh")} dir="auto" /><button type="submit" className="mi-dbtn">{t('intro', 'v3codeGo')}</button></div>
          </form>
        </div>
        {door && <div className="mi-v3sample" id="mi-go">
          <p className="mi-kicker gold">{t('intro', 'examK')}</p><h2>{t('intro', 'examH')}</h2>
          <p className="mi-voice">{t('intro', 'examNote', { door: door.type === 'placement' ? t('intro', 'doorAdap') : door.code === 'SYS-COMPREHENSIVE' ? t('intro', 'doorComp') : doorName(door) })}</p>
          <p className="mi-kicker gold">{t('intro', sampleQ.skill)}</p>
          <div className="mi-arab" dir="rtl" lang="ar"><p className="mi-q">{sampleQ.prompt}</p><div className="mi-opts-arab two">{sampleQ.options.map((o, i) => <button key={o} type="button" lang="ar" dir="rtl" className={sampleAns === null ? '' : i === sampleQ.answer ? 'right' : i === sampleAns ? 'wrong' : 'dim'} aria-pressed={sampleAns === i} onClick={() => setSampleAns(i)} data-testid="mi-sample-opt">{o}</button>)}</div>
            {sampleAns !== null && <p className={`mi-samplefb${sampleAns === sampleQ.answer ? ' ok' : ''}`} role="status" data-testid="mi-sample-fb">{sampleAns === sampleQ.answer ? t('intro', 'sampleRight') : t('intro', 'sampleWrong', { answer: sampleQ.options[sampleQ.answer] })}</p>}</div>
          <button type="button" className="mi-go" onClick={() => setStep('register')} data-testid="mi-go-register"><Icon name="next" />{t('intro', 'goRegister')}</button>
        </div>}
      </section>}

      {/* ===== CEFR — ست بطاقات تنقلب (ثلاثي الأبعاد) ===== */}
      <section className="mi-v3sec" id="mi-cefr"><p className="mi-kicker gold">{t('intro', 'v3cefrK')}</p><h2>{t('intro', 'v3cefrH')}</h2><p className="mi-note">{t('intro', 'v3flip')}</p>
        <div className="mi-v3bands">{(['basic', 'independent', 'proficient'] as const).map((b) => <span key={b} className={b}>{bandName(b)} · {BANDS_EN[b]} ({b === 'basic' ? 'A1–A2' : b === 'independent' ? 'B1–B2' : 'C1–C2'})</span>)}</div>
        <div className="mi-levels v3">{LEVELS.map((lv) => { const c = cefr(lv); const b = bandOf(lv); const open = flipLv === lv; return <article key={lv} className={`mi-level ${b}${open ? ' open' : ''}`} data-testid={`mi-level-${lv}`} onMouseEnter={() => !reduced && setFlipLv(lv)} onMouseLeave={() => !reduced && setFlipLv(null)}>
          <button type="button" className="mi-lvflip" aria-expanded={open} onClick={() => setFlipLv(open ? null : lv)}>
            <div className="mi-lvface front"><div className="mi-lvcode"><b>{lv}</b><small>{c.en}</small></div><h3>{c.title}<small>{c.desc}</small></h3><p className="mi-lvcan">{c.can}</p></div>
            <div className="mi-lvface back"><div className="mi-lvcode"><b>{lv}</b><small>{bandName(b)}</small></div><p className="mi-lvline">{t('intro', lv.toLowerCase())}</p><p className="mi-specimen" dir="rtl" lang="ar"><small>عربي · {lv}</small>{SAMPLES[lv]}</p></div>
          </button></article>; })}</div>
      </section>

      {/* ===== الختام ===== */}
      <section className="mi-band mi-finale v3"><div className="mi-split">
        <div><p className="mi-kicker gold">{t('intro', 'learnK')}</p><h2>{t('intro', 'v3finalH')}</h2><p>{t('intro', 'learn')}</p><button type="button" className="mi-go" onClick={startNow} data-testid="mi-start-bottom"><Icon name="play" />{t('intro', 'v3cta')}</button></div>
        <div className="mi-tools">{([['prog', 'progS', '/programs'], ['sim', 'simS', '/sim'], ['kit', 'kitS', '/resources'], ['live', 'liveS', '/on-air']] as const).map(([a, b, href]) => <a key={href} className="mi-tool" href={href}><strong>{t('intro', a)}</strong><span>{t('intro', b)}</span></a>)}</div>
      </div></section>
    </>}

    {step === 'register' && <>
      <Hero kicker={t('register', 'kicker')} title={t('register', 'title')} lead={t('register', 'lead')} />
      <div className="mi-wrap narrow">
        {invite && <div className="mi-invite light" data-testid="mi-invite"><b>{x('invite_for')}:</b> {invite.label_ar} · {invite.exit ? x('exit_title') : t('intro', invite.exam_mode === 'adaptive' ? 'adap' : 'comp')}</div>}
        {invite?.exit && <ExitInviteCard ex={invite.exit} x={x} ar={lang === 'ar'} />}
        <button type="button" className="mi-back" onClick={() => setStep('intro')}>{t('register', 'back')}</button>
        <form className="mi-card" onSubmit={submitRegister} data-testid="mi-register">
          <div className="mi-grid1">
            <label>{t('register', 'name')}<input value={cand.name} onChange={(e) => setCand({ ...cand, name: e.target.value })} placeholder={t('register', 'namePh')} maxLength={120} required autoComplete="name" /></label>
            <label>{t('register', 'email')}<input type="email" value={cand.email} onChange={(e) => setCand({ ...cand, email: e.target.value })} readOnly={!!invite?.recipient} maxLength={160} required autoComplete="email" dir="ltr" placeholder="name@example.com" /></label>
            {witCfg?.mode === 'remote' && <label>{x('wit_city')}<input value={cand.city} onChange={(e) => setCand({ ...cand, city: e.target.value })} maxLength={60} autoComplete="address-level2" data-testid="mi-city" /></label>}
            {invite?.exit?.identity_mode === 'email_id' && <label>{x('svc_id')}<input value={cand.idNumber} onChange={(e) => setCand({ ...cand, idNumber: e.target.value })} maxLength={40} required dir="ltr" inputMode="numeric" autoComplete="off" data-testid="mi-svc-id" /></label>}
            {invite?.exit?.needs_pin && <label>{x('svc_pin')} <small>— {x('svc_pin_hint')}</small><input value={pin} onChange={(e) => setPin(e.target.value.toUpperCase())} maxLength={8} required dir="ltr" autoComplete="off" data-lpignore="true" style={{ letterSpacing: 4, fontWeight: 900 }} data-testid="mi-svc-pin" /></label>}
            <div className="mi-two">
              <label>{t('register', 'phone')} <small>({t('register', 'phoneOpt')})</small><input value={cand.phone} onChange={(e) => setCand({ ...cand, phone: e.target.value })} maxLength={40} autoComplete="tel" dir="ltr" placeholder="+9665xxxxxxxx" /></label>
              <label>{t('register', 'native')}<select value={cand.nativeLanguage} onChange={(e) => setCand({ ...cand, nativeLanguage: e.target.value })}><option value="">{t('register', 'nativePh')}</option>{(copy.native || []).map((n) => <option key={n.value} value={n.value}>{n.labels[lang] || n.labels.en || n.value}</option>)}</select></label>
            </div>
            <div><span className="mi-label">{t('register', 'studied')}</span><div className="mi-yes">{[true, false].map((v) => <button key={String(v)} type="button" className={cand.studiedBefore === v ? 'on' : ''} onClick={() => setCand({ ...cand, studiedBefore: v })}>{t('register', v ? 'yes' : 'no')}</button>)}</div></div>
            <label>{t('register', 'purpose')}<select value={cand.purpose} onChange={(e) => setCand({ ...cand, purpose: e.target.value })}><option value="">{t('register', 'purposePh')}</option>{PURPOSE.map(([ar, k]) => <option key={k} value={ar}>{t('register', k)}</option>)}</select></label>
            <fieldset className="mi-access" data-testid="mi-access"><legend>{x('access_k')}</legend><p className="mi-muted">{x('access_h')}</p>
              <div className="mi-row"><span className="mi-label">{x('access_time')}:</span>{([1, 1.25, 1.5] as const).map((v) => <label key={v} className="mi-radio"><input type="radio" name="xtime" checked={access.time === v} onChange={() => setAccess({ ...access, time: v })} />{v === 1 ? x('access_none') : `×${v}`}</label>)}</div>
              <div className="mi-row">{(['simple', 'contrast', 'large'] as const).map((k) => <label key={k} className="mi-radio"><input type="checkbox" checked={access[k]} onChange={(e) => setAccess({ ...access, [k]: e.target.checked })} />{x(`access_${k}`)}</label>)}</div>
            </fieldset>
          </div>
          {witCfg && <Witness cfg={witCfg} phase="setup" ar={lang === 'ar'} post={post} onSetup={onWitSetup} register={regWit} />}
          {witCfg?.camera && (!wit.ready || !wit.consent) && !err && <p className="mi-note" data-testid="mi-wit-hint">{wit.error || x(wit.ready ? 'wit_consent_wait' : witCfg?.identity && !wit.identity && !wit.error ? 'wit_id_wait' : 'wit_wait')}</p>}
          {err && <p className="mi-alert" role="alert" data-testid="mi-err">{err}</p>}
          <button type="submit" className="mi-go wide" disabled={busy || (!!witCfg?.camera && (!wit.ready || !wit.consent))} aria-busy={busy || undefined} data-testid="mi-register-submit"><Icon name={busy ? 'spinner' : 'check'} />{busy ? t('register', 'saving') : t('register', 'submit')}</button>
          <p className="mi-note center">{t('register', 'privacy')}</p>
        </form>
      </div>
    </>}

    {step === 'rules' && <>
      <Hero kicker={x('rules_k')} title={x('rules_h')} lead={x('rules_lead')} />
      <div className="mi-wrap narrow">
        <button type="button" className="mi-back" onClick={() => { setErr(''); if (previewRules) window.location.href = '/miaar'; else setStep('register'); }}>{t('register', 'back')}</button>
        <section className="mi-card mi-rules" data-testid="mi-rules" data-version={rules?.version || 0}>
          {/* بطاقة الاختبار الحيّة: تُبنى من معطيات الاختبار الفعلية لا من نصّ يدوي */}
          <div className="mi-rules-card" data-testid="mi-rules-card">
            <p className="mi-kicker gold">{x('rules_card')}</p>
            <dl>
              <div><dt>{x('rules_exam')}</dt><dd>{invite?.exit ? `${x('exit_title')} · ${invite.exit.level}` : invite ? invite.label_ar : door ? (lang === 'ar' ? door.name_ar : door.name_en) : t('intro', examMode === 'adaptive' ? 'adap' : 'comp')}</dd></div>
              <div><dt>{x('rules_time')}</dt><dd>{invite?.exit?.minutes ? x('rules_min', { n: invite.exit.minutes }) : door?.minutes ? x('rules_min', { n: door.minutes }) : examMode === 'adaptive' ? x('rules_time_adaptive') : x('rules_min', { n: 50 })}</dd></div>
              {invite?.exit?.counts && <div><dt>{x('rules_sections')}</dt><dd>{Object.entries(invite.exit.counts).filter(([, n]) => n > 0).map(([k, n]) => `${ringSkill(k)} ${n}`).join(' · ')}</dd></div>}
              <div><dt>{x('rules_mode')}</dt><dd data-testid="mi-rules-mode">{!witCfg || witCfg.mode === 'room' ? x('rules_mode_room') : witCfg.mode === 'remote' ? x('rules_mode_remote') : x('rules_mode_camera', { n: witCfg.interval || 45 })}</dd></div>
            </dl>
          </div>
          {!rules && <p className="mi-note" data-testid="mi-rules-loading">{x('rules_loading')}</p>}
          {rules && <>
            <div className="mi-rules-meta"><span data-testid="mi-rules-meta">{x('rules_meta', { v: rules.version, n: countPoints(lang === 'ar' ? rules.ar : rules.en) })}</span>
              <button type="button" className="mi-link" onClick={toggleRead} aria-pressed={reading} data-testid="mi-rules-listen"><Icon name={reading ? 'pause' : 'play'} />{reading ? x('rules_stop') : x('rules_listen')}</button>
              <span className="mi-rules-pct" aria-live="polite" data-testid="mi-rules-progress">{x('rules_progress', { p: readPct })}</span></div>
            <div className="mi-rules-box" ref={rulesBox} tabIndex={0} lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-testid="mi-rules-box" aria-label={x('rules_h')}>
              {parseRules(lang === 'ar' ? rules.ar : rules.en).map((b, i) => b.kind === 'h' ? <h3 key={i}>{b.text}</h3> : b.kind === 'ul' ? <ul key={i}>{(b.items || []).map((it, j) => <li key={j}>{it}</li>)}</ul> : <p key={i}>{b.text}</p>)}
              <p className="mi-rules-end" data-testid="mi-rules-end">— {lang === 'ar' ? 'نهاية التعليمات' : 'End of instructions'} —</p>
            </div>
            {!rulesRead && <p className="mi-note" data-testid="mi-rules-read-hint">{x('rules_read_hint')}</p>}
            <label className={`mi-rules-agree${rulesRead ? '' : ' off'}`}><input type="checkbox" checked={rulesAgree} disabled={!rulesRead} onChange={(e) => setRulesAgree(e.target.checked)} data-testid="mi-rules-agree" /><span>{x('rules_agree')}</span></label>
            {err && <p className="mi-alert" role="alert" data-testid="mi-err">{err}</p>}
            {previewRules ? <a className="mi-go wide" href="/miaar" data-testid="mi-rules-preview"><Icon name="home" />{lang === 'ar' ? 'هذه معاينة — إلى صفحة مِعيار' : 'Preview only — go to Miaar'}</a>
              : <button type="button" className="mi-go wide" disabled={busy || !rulesRead || !rulesAgree} onClick={() => void afterRules()} aria-busy={busy || undefined} data-testid="mi-rules-go"><Icon name={busy ? 'spinner' : 'check'} />{busy ? t('register', 'saving') : x('rules_go')}</button>}
            <p className="mi-note center">{x('rules_signed', { v: rules.version })}</p>
          </>}
        </section>
      </div>
    </>}

    {step === 'probe' && <>
      <Hero kicker={`${x('probe_k')} · ${t('gate', 'resultKicker')}`} title={x('probe_h')} />
      <div className="mi-wrap narrow"><section className="mi-card" data-testid="mi-probe">
        {!probeDone && probe[probeIdx] && <div>
          <p className="mi-meta">{x('probe_q', { n: probeIdx + 1 })} · {probe[probeIdx].level} · {ringSkill(probe[probeIdx].skill)}</p>
          <div className="mi-arab plain" dir="rtl" lang="ar"><p className="mi-q">{probe[probeIdx].prompt}</p>
            <div className="mi-opts-arab">{probe[probeIdx].options.map((o) => <button key={o.id} type="button" className={probeAns[probe[probeIdx].id] === o.id ? 'on' : ''} onClick={() => { setProbeAns({ ...probeAns, [probe[probeIdx].id]: o.id }); setTimeout(() => { if (probeIdx < probe.length - 1) setProbeIdx(probeIdx + 1); else setProbeDone(true); }, 250); }} data-testid="mi-probe-opt">{o.text}</button>)}</div></div>
          <button type="button" className="mi-link" onClick={() => void startTest(false)} disabled={busy}>{x('probe_skip')}</button>
        </div>}
        {probeDone && <div data-testid="mi-probe-done">
          <div className="mi-result-dark"><p className="mi-kicker gold">{t('gate', 'resultKicker')}</p><strong>{t('gate', 'score', { n: Object.keys(probeAns).length })}</strong><p>{t('gate', 'indicator')}</p></div>
          <p className="mi-touch">{t('gate', 'touch')}</p>
          {err && <p className="mi-alert" role="alert" data-testid="mi-err">{err}</p>}
          <button type="button" className="mi-go" onClick={() => void startTest(true)} disabled={busy} data-testid="mi-begin">{busy ? t('register', 'saving') : x('probe_start')}</button>
        </div>}
      </section></div>
    </>}

    {step === 'test' && session && current && <section className="mi-test" data-testid="mi-test" data-voice-exam="1">
      <div className="mi-tbar">
        <div className="mi-levels-strip" aria-hidden="true">{session.currentLevelIndex === FLOOR_INDEX && <span className="now floor">{x('floor_level')}</span>}{LEVELS.map((lv, i) => <span key={lv} className={`${i === session.currentLevelIndex ? 'now' : i < session.currentLevelIndex ? 'done' : ''}${i < session.startLevelIndex ? ' skip' : ''}`}>{lv}</span>)}</div>
        <div className="mi-tools-row">
          {session.paper && <span className={`mi-tpill mi-paper ${session.paper}`} data-testid="mi-paper" title={lang === 'ar' ? `الورقة ${session.paper === 'b' ? 'ب' : 'أ'}` : `Paper ${session.paper.toUpperCase()}`} aria-label={lang === 'ar' ? `الورقة ${session.paper === 'b' ? 'ب' : 'أ'}` : `Paper ${session.paper.toUpperCase()}`}>{lang === 'ar' ? (session.paper === 'b' ? 'ب' : 'أ') : session.paper.toUpperCase()}</span>}
          <span className="mi-tpill" data-testid="mi-level">{t('test', 'levelNow', { level: session.currentLevel === FLOOR_LEVEL ? x('floor_level') : session.currentLevel })}</span>{session.plan && session.plan.type !== 'placement' && session.plan.code !== 'SYS-COMPREHENSIVE' && <span className="mi-tpill" data-testid="mi-plan">{lang === 'ar' ? session.plan.name_ar : session.plan.name_en || session.plan.name_ar}</span>}
          <span className="mi-tpill">{t('test', 'qOf', { a: qIdx + 1, b: levelQs.length })} · <b>{t('test', 'answered', { n: answeredInLevel })}</b></span>
          <span className={`mi-tpill${remaining < 300 ? ' low' : ''}`} aria-live="polite" data-testid="mi-clock" data-voice-time="1">{t('test', 'time', { clock: clock(remaining) })}</span>
          <button type="button" className="mi-link" onClick={() => setShowEnd(true)}>{t('test', 'end')}</button>
        </div>
      </div>
      <div className="mi-progress"><span style={{ width: `${Math.round((answeredInLevel / Math.max(1, levelQs.length)) * 100)}%` }} /></div>
      {access.simple && <p className="mi-simple">{x('simple_test')}</p>}
      <div className={`mi-main${passage ? ' pass' : ''}`}>
        {passage && <aside className="mi-read" data-testid="mi-passage">
          <div className="mi-read-h"><p><strong>{passage.skill === 'listening' ? t('test', 'listening') : t('test', 'reading')}</strong><small>{passage.title} · {passage.level}</small></p></div>
          <div className="mi-read-b">{passage.skill === 'listening' ? <Player key={passage.id} url={passage.audioUrl} title={passage.title} policy={passage.player || { speeds: [1], replays: 1 }} t={(k, v) => t('player', k, v)} x={x} /> : <p className="mi-text" dir="rtl" lang="ar">{passage.text}</p>}</div>
        </aside>}
        <article className={`mi-qcard${deferred.has(current.id) ? ' mark' : ''}`}>
          <div className="mi-tags"><span className={`mi-skilltag ${current.skill === 'reading' ? 'read' : current.skill === 'listening' ? 'listen' : ''}`}>{skillName(current.skill)}</span><span className="mi-leveltag">{current.level === FLOOR_LEVEL ? x('floor_level') : current.level}</span>{deferred.has(current.id) && <span className="mi-flag">{t('test', 'deferred')}</span>}<span className="mi-count">{t('test', 'qOf', { a: qIdx + 1, b: levelQs.length })}</span></div>
          {current.stimulus?.image && <img className="mi-stim" src={current.stimulus.image} alt={current.stimulus.alt || ''} />}
          <h2 className="mi-qtext" dir="rtl" lang="ar" data-voice-read="1">{current.type === 'cloze_bank' ? (lang === 'ar' ? COMP_LABELS_AR : COMP_LABELS_EN).clozeHint : current.questionText}</h2>
          {current.type === 'picture_choice' && <p className="mi-muted">{x('pick_picture')}</p>}
          {current.type === 'matching' && <Matcher key={current.id} left={current.left || []} options={current.options} value={answers[current.id] || null} disabled={busy} onComplete={(v) => void choose(v)} labels={lang === 'ar' ? COMP_LABELS_AR : COMP_LABELS_EN} />}
          {(current.type === 'ordering' || current.type === 'picture_sequence') && <Orderer key={current.id} options={current.options} pictures={current.type === 'picture_sequence'} value={answers[current.id] || null} disabled={busy} onComplete={(v) => void choose(v)} labels={lang === 'ar' ? COMP_LABELS_AR : COMP_LABELS_EN} />}
          {current.type === 'cloze_bank' && <Cloze key={current.id} hint={false} text={current.questionText} options={current.options} value={answers[current.id] || null} disabled={busy} onComplete={(v) => void choose(v)} labels={lang === 'ar' ? COMP_LABELS_AR : COMP_LABELS_EN} />}
          {!COMPOSITE.has(current.type) && <div className={`mi-opts${current.type === 'picture_choice' ? ' pics' : ''}`} role="radiogroup" aria-label={t('test', 'choices')} data-voice-read="2">
            {current.options.map((o, i) => <button key={o.id} type="button" role="radio" aria-checked={answers[current.id] === o.id} className={`mi-opt${answers[current.id] === o.id ? ' on' : ''}`} onClick={() => void choose(o.id)} data-testid="mi-opt">
              <span className="mi-letter">{letters[i]}</span>{o.image ? <img src={o.image} alt={o.alt || o.text || ''} /> : <span dir="rtl" lang="ar">{optionText(current, o)}</span>}<span className="mi-check" aria-hidden="true">{answers[current.id] === o.id ? '✓' : ''}</span>
            </button>)}
          </div>}
          <div className="mi-tfoot">
            <p className="mi-hint">{!access.simple && t('test', 'shortcuts')}</p>
            <div className="mi-actions">
              <button type="button" className={`mi-defer${deferred.has(current.id) ? ' on' : ''}`} onClick={() => setDeferred((d) => { const c = new Set(d); c.has(current.id) ? c.delete(current.id) : c.add(current.id); return c; })} aria-pressed={deferred.has(current.id)}>{deferred.has(current.id) ? t('test', 'clear') : t('test', 'defer')}</button>
              <button type="button" className="mi-next" onClick={() => void next()} disabled={busy} data-testid="mi-next" data-voice-next="1"><Icon name="next" />{t('test', 'next')}</button>
            </div>
          </div>
        </article>
      </div>
      <nav className="mi-nav" aria-label={t('test', 'levelNow', { level: session.currentLevel })}>{levelQs.map((q, i) => <button key={q.id} type="button" className={`mi-num${i === qIdx ? ' now' : ''}${answers[q.id] ? ' ok' : ''}${deferred.has(q.id) ? ' def' : ''}`} onClick={() => setQIdx(i)} aria-current={i === qIdx}>{i + 1}</button>)}</nav>
      {showEnd && <div className="mi-modal" role="dialog" aria-modal="true" aria-label={t('test', 'endMenu')}><div className="mi-card">
        <h3>{t('test', 'endMenu')}</h3><p className="mi-muted">{t('test', 'toReviewHint')}</p>
        <div className="mi-actions"><button type="button" className="mi-defer" onClick={() => setShowEnd(false)}>{t('test', 'cancel')}</button><button type="button" className="mi-next" onClick={() => { setShowEnd(false); setStep('review'); }} data-testid="mi-to-review">{t('test', 'toReview')}</button></div>
      </div></div>}
    </section>}

    {step === 'review' && session && <>
      <Hero kicker={t('review', 'kicker')} title={t('review', 'title')} lead={t('review', 'lead')} />
      <div className="mi-wrap"><section className="mi-card" data-testid="mi-review">
        {(() => { const shown = session.form?.questions.filter((q) => { const li = q.level === FLOOR_LEVEL ? FLOOR_INDEX : (LEVELS as readonly string[]).indexOf(q.level); return li <= Math.max(session.currentLevelIndex, session.startLevelIndex) && li >= Math.min(session.currentLevelIndex, session.startLevelIndex); }) || []; const done = shown.filter((q) => answers[q.id]).length; const pend = shown.length - done;
          return <>
            <div className="mi-stats"><div className="mi-stat"><span>{t('review', 'shown')}</span><b>{shown.length}</b></div><div className="mi-stat"><span>{t('review', 'answered')}</span><b>{done}</b></div><div className="mi-stat"><span>{t('review', 'deferred')}</span><b>{deferred.size}</b></div><div className="mi-stat"><span>{t('review', 'timeLeft')}</span><b>{clock(remaining)}</b></div></div>
            {pend > 0 && <p className="mi-alert soft">{t('review', 'pending', { n: pend })}</p>}
            <div className="mi-nav">{shown.map((q) => <button key={q.id} type="button" className={`mi-num${answers[q.id] ? ' ok' : ''}${deferred.has(q.id) ? ' def' : ''}`} title={`${q.level} · ${skillName(q.skill, true)}`} onClick={() => { if (q.level === session.currentLevel && session.status === 'active' && !session.finishReason) { setQIdx(levelQs.findIndex((z) => z.id === q.id)); setStep('test'); } }}>{q.level} · {shown.indexOf(q) + 1}</button>)}</div>
            {/* P100-A1 «حارس الإنهاء المبكّر»: أقلّ من MIN_VALID_ANSWERS إجابة والجلسة ما زالت نشطة → تحذير صريح وزرّ ثانٍ (اكتُشف 29/11: نتيجتان 0% بـ 1 و8 إجابات) */}
            {fewGuard && <p className="mi-alert" role="alert" data-testid="mi-few-warn">{t('review', 'fewWarn', { n: done, min: MIN_VALID_ANSWERS })}</p>}
            <div className="mi-actions">
              {session.status === 'active' && !session.finishReason && <button type="button" className="mi-defer" onClick={() => { setFewGuard(false); setStep('test'); }}>{fewGuard ? t('review', 'fewBack') : t('review', 'continue')}</button>}
              <button type="button" className={fewGuard ? 'mi-defer' : 'mi-next'} onClick={() => { const early = done < MIN_VALID_ANSWERS && session.status === 'active' && !session.finishReason && remaining > 0; if (early && !fewGuard) { setFewGuard(true); return; } void doFinish('quit'); }} disabled={busy} data-testid="mi-confirm">{fewGuard ? t('review', 'fewAnyway') : t('review', 'confirm')}</button>
            </div>
          </>; })()}
        {err && <p className="mi-alert" role="alert">{err}</p>}
      </section></div>
    </>}

    {step === 'entry' && report && (() => { const E = entryPromptFor(lang === 'ar' ? 'ar' : 'en'); return <>
      <Hero kicker={E.kicker} title={E.title} />
      <div className="mi-wrap narrow"><EntryLine lang={lang} post={post} onDone={() => setStep('result')} /></div>
    </>; })()}
    {step === 'result' && report && roomOpen && room && <section className="mi-result" data-testid="mi-result-room"><PerformanceRoom room={room} lang={lang} post={post} onUpdate={onRoomUpdate} onExit={() => setRoomOpen(false)} /></section>}
    {step === 'result' && report && !roomOpen && <ResultCard report={report} code={code} name={resultName} lang={lang} t={t} x={x} site={site} copied={copied} roomInvite={room ? { pending: roomPending, tasks: room.tasks.map((t) => t.skill), onEnter: () => setRoomOpen(true) } : null} onCopy={async () => { try { await navigator.clipboard.writeText(`${site}/miaar/result/${code}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* */ } }} onLang={setLang} copy={copy} />}
    <Foot />
  </main>;
}

/** الإطار الأوروبي — الصفحة الأولى (نص المالك: الوصف العام للمتعلّم + الكفاءة التواصلية المستهدفة) */
const CEFR_AR: Record<Level, { title: string; en: string; desc: string; can: string }> = {
  A1: { title: 'مبتدئ', en: 'Breakthrough', desc: 'مستخدم أساسي', can: 'فهم واستخدام تعبيرات مألوفة يومية، تقديم النفس والآخرين، طرح أسئلة شخصية بسيطة.' },
  A2: { title: 'دون المتوسط', en: 'Waystage', desc: 'مستخدم أساسي', can: 'فهم الجمل والعبارات الشائعة المتعلقة بالمجالات ذات الأهمية المباشرة (المعلومات الشخصية، التسوق).' },
  B1: { title: 'متوسط', en: 'Threshold', desc: 'مستخدم مستقل', can: 'التعامل مع المواقف المتوقعة أثناء السفر، وإنتاج نصوص مترابطة حول مواضيع مألوفة أو اهتمامات شخصية.' },
  B2: { title: 'فوق المتوسط', en: 'Vantage', desc: 'مستخدم مستقل', can: 'فهم الأفكار الرئيسة للنصوص المعقدة، والتحدث بطلاقة وعفوية مع الناطقين الأصليين دون تكلف.' },
  C1: { title: 'متقدم', en: 'Effective Operational Proficiency', desc: 'مستخدم متمكن', can: 'فهم مجموعة واسعة من النصوص الطويلة والصعبة، والتعبير بمرونة وفعالية لأغراض أكاديمية ومهنية.' },
  C2: { title: 'تمكن رفيع', en: 'Mastery', desc: 'مستخدم متمكن', can: 'الاستيعاب بسهولة لكل ما يُسمع أو يُقرأ، والقدرة على صياغة الملخصات وإعادة البنية بطلاقة دقيقة.' },
};
const CEFR_EN: Record<Level, { title: string; en: string; desc: string; can: string }> = {
  A1: { title: 'Beginner', en: 'Breakthrough', desc: 'Basic user', can: 'Understand and use familiar everyday expressions; introduce yourself and others; ask simple personal questions.' },
  A2: { title: 'Elementary', en: 'Waystage', desc: 'Basic user', can: 'Understand sentences and common expressions on areas of immediate relevance (personal information, shopping).' },
  B1: { title: 'Intermediate', en: 'Threshold', desc: 'Independent user', can: 'Deal with situations likely to arise while travelling; produce connected text on familiar topics or personal interests.' },
  B2: { title: 'Upper intermediate', en: 'Vantage', desc: 'Independent user', can: 'Understand the main ideas of complex texts; interact fluently and spontaneously with native speakers without strain.' },
  C1: { title: 'Advanced', en: 'Effective Operational Proficiency', desc: 'Proficient user', can: 'Understand a wide range of demanding, longer texts; express ideas flexibly and effectively for academic and professional purposes.' },
  C2: { title: 'Mastery', en: 'Mastery', desc: 'Proficient user', can: 'Understand with ease virtually everything heard or read; summarise and reconstruct arguments with precise fluency.' },
};
const BANDS_AR: Record<string, string> = { basic: 'مستخدم أساسي', independent: 'مستخدم مستقل', proficient: 'مستخدم متمكن' };
const BANDS_EN: Record<string, string> = { basic: 'Basic user', independent: 'Independent user', proficient: 'Proficient user' };
/** عيّنة «من هذا الباب» — كما في مِعيار الأصلي (عرض فقط، لا تُحتسب) */
const EXAMS: Record<'comprehensive' | 'adaptive', { skill: string; prompt: string; options: string[]; answer: number }> = {
  comprehensive: { skill: 'skRead', prompt: 'قرأتُ الرسالة مرتين، ثم رددتُ عليها.\nماذا فعلتُ قبل الرد؟', options: ['قرأتُ الرسالة', 'نمتُ', 'سافرتُ', 'أغلقتُ الباب'], answer: 0 },
  adaptive: { skill: 'skVocab', prompt: 'الجو حار. تطلب:', options: ['ماء بارد', 'معطف', 'كتاب', 'قلم'], answer: 0 },
};

function LangPicker({ copy, lang, onPick, label, search, none }: { copy: Copy | null; lang: string; onPick: (v: string) => void; label: string; search: string; none: string }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const langs = copy?.langs || []; const cur = langs.find((l) => l.id === lang);
  const list = langs.filter((l) => !q || l.find.toLowerCase().includes(q.toLowerCase()) || l.name.toLowerCase().includes(q.toLowerCase()));
  return <div className="mi-pick">
    <button type="button" className="mi-langbtn" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="listbox" aria-label={label} data-testid="mi-lang"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#D4614A" strokeWidth="1.6" /><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" fill="none" stroke="#D4614A" strokeWidth="1.4" /></svg><span>{cur?.name || lang}</span></button>
    {open && <div className="mi-menu" role="listbox"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={search} aria-label={search} />
      {list.map((l) => <button key={l.id} type="button" role="option" aria-selected={l.id === lang} lang={l.id} dir={RTL.has(l.id) ? 'rtl' : 'ltr'} onClick={() => { onPick(l.id); setOpen(false); setQ(''); }}>{l.name}</button>)}{!list.length && <p className="mi-note">{none}</p>}</div>}
  </div>;
}

/** مشغّل الاستماع (م2-أ): تشغيل + إعادات بحسب سياسة المستوى · سرعات 0.75/1/1.25 حتى B1 · «يُقرأ مرتين» لما قبل A1 */
function Player({ url, title, policy, t, x }: { url: string | null; title: string; policy: Player; t: (k: string, v?: any) => string; x: (k: string, v?: any) => string }) {
  const ref = useRef<HTMLAudioElement | null>(null); const [plays, setPlays] = useState(0); const [playing, setPlaying] = useState(false); const [failed, setFailed] = useState(!url); const [speed, setSpeed] = useState(1);
  const MAX = 1 + Math.max(0, policy.replays);
  const play = () => { if (plays >= MAX) return; if (!url || failed) { try { const u = new SpeechSynthesisUtterance(title); u.lang = 'ar-SA'; u.rate = speed; speechSynthesis.speak(u); setPlays(plays + 1); } catch { /* */ } return; } const a = ref.current; if (!a) return; a.currentTime = 0; a.playbackRate = speed; a.play().then(() => { setPlaying(true); setPlays(plays + 1); }).catch(() => setFailed(true)); };
  return <div className="mi-player" role="group" aria-label={t('aria', { title })}>
    {url && <audio ref={ref} src={url} preload="auto" onEnded={() => setPlaying(false)} onError={() => setFailed(true)} />}
    <div className="mi-eq" aria-hidden="true">{[18, 34, 26, 44, 30, 22, 38, 28, 16, 36, 24, 40].map((h, i) => <span key={i} style={{ height: h, opacity: playing ? 1 : 0.45 }} />)}</div>
    <div className="mi-pctl"><button type="button" className="mi-play" onClick={play} disabled={plays >= MAX || playing} data-testid="mi-play">{playing ? '…' : plays === 0 ? `▶ ${t('play')}` : `↻ ${t('replay', { n: MAX - plays })}`}</button><span className="mi-psoft">{x('replays_left', { n: Math.max(0, MAX - Math.max(1, plays)) })}</span></div>
    {policy.speeds.length > 1 && <div className="mi-speed" role="group" aria-label={x('speed')} data-testid="mi-speed"><span>{x('speed')}</span>{policy.speeds.map((v) => <button key={v} type="button" className={v === speed ? 'on' : ''} aria-pressed={v === speed} disabled={playing} onClick={() => { setSpeed(v); if (ref.current) ref.current.playbackRate = v; }}>×{v}</button>)}</div>}
    {policy.twice && <p className="mi-pnote">{x('twice')}</p>}
    {failed && !url && <p className="mi-pnote">{t('tts')}</p>}{failed && url && <p className="mi-pnote">{t('failed')}</p>}
  </div>;
}

function ResultCard({ report, code, name, lang, t, x, site, copied, onCopy, onLang, copy, roomInvite = null }: { roomInvite?: { pending: boolean; tasks: string[]; onEnter: () => void } | null; report: any; code: string | null; name: string; lang: string; t: (s: string, k: string, v?: any) => string; x: (k: string, v?: any) => string; site: string; copied: boolean; onCopy: () => void; onLang: (v: string) => void; copy: Copy | null }) {
  const sum = report?.ملخص_التسكين || {}; const demo: Level = sum.المستوى_المثبت || report.المستوى_العام || 'A1'; const entry: Level = sum.مستوى_الالتحاق_المقترح || demo;
  const conf = report?.ميزان_الثقة?.الرمز || 'medium'; const stats = report?.احصائيات || {}; const levels: any[] = report?.مستويات_تفصيلية || [];
  const ar = lang === 'ar'; const canDo = (CAN_DO[demo] || CAN_DO.A1)[ar ? 'ar' : 'en'];
  const url = code ? `${site}/miaar/result/${code}` : ''; const who = report?.بيانات_المتقدم?.الاسم && report.بيانات_المتقدم.الاسم !== '—' ? report.بيانات_المتقدم.الاسم : name;
  const weakest = SKILLS.filter((k) => stats[k]?.answered > 0).sort((a, b) => stats[a].percent - stats[b].percent)[0];
  const sk = (k: string) => t('result', ({ grammar_vocab: 'gShort', reading: 'rShort', listening: 'lShort' } as any)[k]);
  return <section className="mi-result" data-testid="mi-result">
    <div className="mi-top mi-nolink"><header className="mi-head"><div className="mi-brandside"><a className="mi-brand" href="/">أَثَر<small>{t('intro', 'brandSub')}</small></a><a className="mi-mark" href="/miaar">مِعيار</a></div><div className="mi-left"><LangPicker copy={copy} lang={lang} onPick={onLang} label={t('intro', 'pageLang')} search={t('intro', 'langSearch')} none={t('intro', 'langNone')} /><ReadSize label={lang === 'ar' ? 'حجم القراءة' : 'Text size'} /></div></header><WayBar lang={lang === 'ar' ? 'ar' : 'en'} /></div>
    <section className="mi-band"><p className="mi-kicker gold">{x('card_k')} · {t('result', 'org')}</p><h1>{who}</h1><p className="mi-lead">{t('result', 'date')}: {new Date(report.تاريخ || Date.now()).toLocaleDateString(ar ? 'ar-SA' : lang)} · {x('nature')}</p></section>
    <div className="mi-wrap"><div className="mi-card">
      {/* م5-أ «سجلّ مِعيار»: شارة الأرشفة وقرار التسكين على البطاقة نفسها — البطاقة المؤرشفة تبقى تعمل */}
      {report?.السجلّ?.مؤرشفة && <p className="mi-ledger arch" data-testid="mi-archived">{ar ? 'نتيجة مؤرشفة — ما زالت صحيحة وقابلة للتحقّق، لكنها خرجت من السجلّ النشط.' : 'Archived result — still valid and verifiable, but no longer in the active ledger.'}</p>}
      {report?.السجلّ?.قرار && <p className="mi-ledger dec" data-testid="mi-decision">{ar ? `قرار التسكين: ${report.السجلّ.قرار.المستوى}` : `Placement decision: ${report.السجلّ.قرار.المستوى}`}{report.السجلّ.قرار.البرنامج ? (ar ? ` · البرنامج: ${report.السجلّ.قرار.البرنامج}` : ` · Program: ${report.السجلّ.قرار.البرنامج}`) : ''}{report.السجلّ.قرار.الشعبة ? (ar ? ` · الشعبة: ${report.السجلّ.قرار.الشعبة}` : ` · Section: ${report.السجلّ.قرار.الشعبة}`) : ''}</p>}
      {/* اقْرَأْ ق1: القرار المعتمد يفتح مستوى التعلّم الذاتي — بالرمز نفسه، بلا حساب */}
      {report?.السجلّ?.قرار && code && <p className="mi-ledger iqra" data-testid="mi-iqra"><a href={`/iqra?code=${encodeURIComponent(code)}`}>{ar ? '«اقْرَأْ — من أَثَر»: ابدأ حلقاتك اليومية في مستوى مستواك ←' : 'Iqra — start your daily self-paced Arabic lessons at your level →'}</a></p>}
      {report?.السجلّ?.رحلة && <p className="mi-ledger journey" data-testid="mi-journey">{ar ? 'لك أكثر من محاولة في مِعيار — ' : 'You have more than one sitting in Miaar — '}<a href={`/miaar/growth/${code}`} data-testid="mi-journey-link">{ar ? 'شاهد رحلتك ونموّك على السُّلّم' : 'see your journey and growth on the scale'}</a></p>}
      {/* م6 «عُبور»: شريط نهاية المستوى — الحكم المركّب · المهارات الخمس · خطّ العبور · الشهادة */}
      {report?.exit && <ExitStrip ex={report.exit} code={code || ""} ar={ar} x={x} svc={report.شهادة || null} practice={(report as any).مِران || null} />}
      {!report?.exit && (report as any)?.مِران && <div className="mi-exit-strip mi-start-strip"><PracticeBox practice={(report as any).مِران} ar={ar} /></div>}
      {/* P39 «إشعارات المتعلّم»: «نبّهني» (اشتراك مجهول برمز النتيجة) + آخر المستجدّات الخاصة بهذه النتيجة */}
      <NoticesStrip n={(report as any)?.تنبيهات || null} code={code || ''} ar={ar} />
      {(report as any)?.نزاهة && <p className={`mi-exit-note mi-wit-${(report as any).نزاهة.الحالة}`} data-testid="mi-integrity" data-status={(report as any).نزاهة.الحالة}><b>{x('wit_strip')}:</b> {x(`wit_${(report as any).نزاهة.الحالة}`)}{(report as any).نزاهة.ملاحظة ? ` — ${(report as any).نزاهة.ملاحظة}` : ''}</p>}
      {report?.السجلّ?.يحتاج_إنسانًا && <p className="mi-ledger wait" data-testid="mi-decision-wait">{ar ? 'قرار التسكين بانتظار مراجعة إنسان — ستصلك النتيجة قريبًا.' : 'Your placement decision awaits human review — you will hear from us soon.'}</p>}
      <div className="mi-rsplit">
        <div>
          <div className={`mi-rlevel lv-${demo}`} data-testid="mi-demo"><small>{x('card_demo')}</small><b style={sum.دون_A1 ? { fontSize: 26 } : undefined}>{sum.دون_A1 ? (ar ? 'ما قبل A1' : 'Pre-A1') : demo}</b><span>{sum.دون_A1 ? (sum.نقطة_البداية_داخل_A1 || x('pre_a1')) : t('result', demo.toLowerCase())}</span></div>
          <div className="mi-rgrid">
            <div className="mi-rstat"><span>{x('card_entry')}</span><b data-testid="mi-entry">{entry}</b></div>
            <div className="mi-rstat"><span>{x('conf')}</span><b className={`mi-conf ${conf}`} data-testid="mi-conf">{x(`conf_${conf}`)}</b></div>
            <div className="mi-rstat"><span>{t('result', 'percent')}</span><b>{report.النسبة_العامة}% <small>({report.الدرجة_الموضوعية})</small></b></div>
            <div className="mi-rstat"><span>{t('result', 'spent')}</span><b>{report.الوقت_المستغرق}</b></div>
          </div>
          {report.اجتياز_المستوى && <div className={`mi-rec ${report.اجتياز_المستوى.اجتاز ? 'teal' : ''}`} data-testid="mi-level-verdict"><span>{ar ? 'اجتياز المستوى' : 'Level exam'} {report.اجتياز_المستوى.المستوى}</span><p><b>{report.اجتياز_المستوى.اجتاز ? (ar ? 'اجتاز ✓' : 'Passed ✓') : (ar ? 'لم يجتز' : 'Not passed')}</b> — {report.اجتياز_المستوى.النسبة}% {ar ? 'من حدّ' : 'vs cut'} {report.اجتياز_المستوى.حد_الاجتياز}%</p></div>}
          <div className="mi-rec"><span>{x('can_do')}</span><ul>{canDo.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
          {report.الموثوقية?.الضوء && <p className="mi-trust" data-testid="mi-trust" data-light={report.الموثوقية.الضوء}><i aria-hidden="true" /><span>{ar ? report.الموثوقية.النص : report.الموثوقية.الضوء === 'green' ? 'This result comes from a form with certified reliability' : report.الموثوقية.الضوء === 'yellow' ? 'This result comes from a form with acceptable reliability' : report.الموثوقية.الضوء === 'red' ? 'This form is under review — the result is indicative' : 'This form is still being calibrated — the result is indicative'}</span> <a href="/miaar/trust" target="_blank" rel="noopener">{ar ? 'سجلّ الصدق' : 'trust ledger'}</a></p>}
        </div>
        <div>
          <h3>{t('result', 'skills')}</h3>
          {SKILLS.map((k) => { const s = stats[k] || { percent: 0, level: '—', answered: 0 }; return <div key={k} className="mi-rskill"><em>{sk(k)}</em><span className="mi-track" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, s.percent))}%` }} /></span><b>{s.answered ? `${s.percent}%` : '—'}</b><small>{s.level}</small></div>; })}
          <h3>{t('result', 'levels')}</h3>
          <div className="mi-rlevels">{levels.map((l) => <div key={l.level} className={`mi-rlv ${l.status}`}><b>{l.level}</b><span>{l.status === 'skipped' ? '↑' : l.total ? `${l.correct}/${l.total}` : '…'}</span></div>)}</div>
          <h3>{x('next_steps')}</h3>
          <ol className="mi-steps"><li><a href={`/programs?level=${entry}`}>{x('step_programs')}</a></li><li>{x('step_keep')}</li>{weakest && <li>{x('step_weak')} — {sk(weakest)} {stats[weakest].percent}%</li>}</ol>
        </div>
      </div>
      {roomInvite && roomInvite.pending && <div className="mi-rec gold mi-room-invite" data-testid="room-invite"><span>{ar ? 'أكمل بطاقتك — غرفة الأداء' : 'Complete your card — performance room'}</span><p>{ar ? `${roomInvite.tasks.length === 2 ? 'مهمّتان قصيرتان' : 'مهمة قصيرة'} بمستواك (${roomInvite.tasks.map((k) => (k === 'writing' ? 'كتابة' : 'تحدّث')).join(' · ')}) يقرؤها ويسمعها إنسان، وتكتمل بطاقتك على الرمز نفسه خلال 48 ساعة. يمكنك تخطّيها.` : `${roomInvite.tasks.length} short task(s) at your level (${roomInvite.tasks.join(' · ')}) read and heard by a human; your card completes on the same code within 48 hours. You may skip.`}</p><button type="button" className="mi-next" onClick={roomInvite.onEnter} data-testid="room-enter">{ar ? 'ادخل غرفة الأداء' : 'Enter the room'}</button></div>}
      {report.المهارات_الإنتاجية && <ProductiveBlock block={report.المهارات_الإنتاجية} ar={ar} onOpen={roomInvite && roomInvite.pending ? roomInvite.onEnter : null} />}
      <div className="mi-rec teal"><span>{t('result', 'recommendation')}</span><p>{report.التوصية}</p>{report.تيسيرات && <p className="mi-note">{report.تيسيرات}</p>}<p className="mi-note">{report.ميزان_الثقة?.الشرح || ''} · {report.سبب_الانتهاء} · {report.نمط_الاختبار || ''}{report.نقطة_البداية ? ` · ${x('probe_k')}: ${report.نقطة_البداية}` : ''}</p></div>
      {code && <div className="mi-code"><div><small>{x('result_code')}</small><b dir="ltr" data-testid="mi-code">{code}</b><a href={url} dir="ltr">{url}</a></div><div className="mi-qr" dangerouslySetInnerHTML={{ __html: qrSvg(url, 96, 'M', '#3A1F36') }} /></div>}
      <div className="mi-actions mi-nolink"><button type="button" className="mi-defer" onClick={() => window.print()}>{t('result', 'print')}</button>{code && <button type="button" className="mi-defer" onClick={onCopy}>{copied ? x('copied') : x('copy_link')}</button>}{code && <a className="mi-defer" href={`/miaar/result/${code}/detail`} data-testid="mi-detail-link">{ar ? 'التقرير التفصيلي' : 'Detailed report'}</a>}<a className="mi-next" href={`/programs?level=${entry}`}>{t('result', 'programs')} →</a></div>
    </div></div>
    {code && <div className="mi-rate"><RateService service="miaar" refId={code} code={code} title={ar ? 'كيف كانت تجربتك مع مِعيار؟' : 'How was your Miaar experience?'} context={{ level: String(demo), lang }} /></div>} {/* هـ-1/4 «تقييم الخدمة» */}
  </section>;
}

/* ===== م6 «عُبور» — بطاقة الدعوة قبل البدء (جدول المواصفات المختصر) ===== */
function ExitInviteCard({ ex, x, ar }: { ex: NonNullable<Invite['exit']>; x: (k: string) => string; ar: boolean }) {
  const names = (X.exit_skills as any)[ar ? 'ar' : 'en'] as Record<string, string>; const c = ex.counts || {};
  const parts = ['listening', 'reading', 'grammar_vocab'].filter((k) => c[k]).map((k) => `${names[k]} ${c[k]}`);
  const tasks = ['writing', 'speaking'].filter((k) => c[k]).map((k) => `${names[k]} ${c[k]}`);
  return <div className="mi-exit-invite" data-testid="mi-exit-invite" dir={ar ? 'rtl' : 'ltr'}>
    <p className="mi-exit-k">{ex.retake_skill ? `${x('exit_retake_of')} — ${names[ex.retake_skill] || ex.retake_skill}` : x('exit_spec')} · {x('exit_level')} <b>{ex.level}</b> · {ex.minutes} {x('exit_min')}</p>
    <p className="mi-exit-cells">{parts.length ? `${parts.join(' · ')} (${x('exit_items')})` : ''}{parts.length && tasks.length ? ' · ' : ''}{tasks.length ? `${tasks.join(' · ')} (${x('exit_tasks')})` : ''}</p>
    {!ex.retake_skill && <p className="mi-exit-rule">{x('exit_rule')}</p>}
    {ex.client_name && <p className="mi-exit-rule mi-svc" data-testid="mi-svc-client"><b>{x('svc_client')}: {ex.client_name}</b> — {x('svc_consent')}{ex.needs_pin ? ` · ${x('svc_pin_hint')}` : ''}</p>}
    {ex.opens_at && Date.parse(ex.opens_at) > Date.now() && <p className="mi-exit-rule">{x('invite_not_open')}</p>}
  </div>;
}
/* ===== P39 «إشعارات المتعلّم» — «نبّهني» + آخر المستجدّات ===== */
const NOTICE_ICON: Record<string, string> = { exit_final: '⚖️', retake_open: '🔁', retake_rem3: '⏳', retake_rem1: '⏰', remedial_new: '🧭', remedial_tmrw: '📅', promoted: '🎓', placed: '🏫', practice_plan: '🗓️', practice_day: '💪', practice_nudge: '🤝' };
function NoticesStrip({ n, code, ar }: { n: { القائمة: any[]; مشترك: boolean } | null; code: string; ar: boolean }) {
  const list = Array.isArray(n?.القائمة) ? n!.القائمة : [];
  if (!code) return null;
  return <section className="mi-notices" data-testid="mi-notices" data-count={list.length}>
    <div className="mi-notices-head">
      <p className="mi-exit-k">{ar ? 'آخر المستجدّات' : 'Latest updates'}{n?.مشترك && <small className="mi-notices-sub" data-testid="mi-notify-sub"> · {ar ? 'لك اشتراك «نبّهني» فعّال' : 'push alerts active'}</small>}</p>
      <PushOptIn lang={ar ? 'ar' : 'en'} topics={['miaar']} extra={{ result: code }} className="mi-btn ghost small" testid="mi-notify" labels={{ idle: ar ? 'نبّهني بأي جديد يخصّ نتيجتي' : 'Alert me about this result', on: ar ? 'التنبيهات مفعّلة على هذا الجهاز — إيقاف' : 'Alerts on for this device — turn off', done: ar ? 'تم — سيصلك إشعار حين يصدر حكمك أو تُفتح لك إعادة أو تُحجز لك جلسة.' : 'Done — you will be alerted when your verdict is issued, a retake opens, or a session is booked.' }} />
    </div>
    {list.length === 0 ? <p className="mi-notices-empty">{ar ? 'لا جديد بعد — كل ما يخصّ هذه النتيجة (الحكم · إعادة مهارة · جلسة تعويض · ترقية · تسكين) سيظهر هنا وعلى جهازك إن فعّلت «نبّهني».' : 'Nothing yet — everything about this result (verdict, retake, remedial session, promotion, placement) will appear here and on your device if you enable alerts.'}</p>
      : <ul className="mi-notices-list">{list.map((m: any) => <li key={m.id} data-kind={m.النوع}><span className="mi-notices-ic" aria-hidden="true">{NOTICE_ICON[m.النوع] || '🔔'}</span><div><b>{m.العنوان}</b><p>{m.النصّ}</p><small>{new Date(m.في).toLocaleString(ar ? 'ar-SA' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' })}{m.دُفع ? (ar ? ' · وصلك إشعارًا' : ' · pushed') : ''}</small></div>{m.الرابط && !String(m.الرابط).includes(`/miaar/result/${code}`) && <a className="mi-btn ghost small" href={m.الرابط}>{ar ? 'افتح' : 'Open'}</a>}</li>)}</ul>}
  </section>;
}

/* ===== م6 «عُبور» — شريط النتيجة ===== */
const NEXT_OF: Record<string, string> = { A1: 'A2', A2: 'B1', B1: 'B2', B2: 'C1', C1: 'C2' };
function ExitStrip({ ex, code, ar, x, svc = null, practice = null }: { ex: any; code: string; ar: boolean; x: (k: string) => string; svc?: any; practice?: any }) {
  const names = (X.exit_skills as any)[ar ? 'ar' : 'en'] as Record<string, string>; const sk = ex.المهارات || {};
  const outcome = String(ex.النتيجة || 'pending'); const final = ex.الحالة === 'final';
  const text = ar ? ex.النص : ex.text_en; const grade = ar ? ex.تقدير_ar : ex.grade_en;
  return <section className="mi-exit" data-testid="mi-exit" data-outcome={outcome}>
    <p className="mi-exit-k">{ar ? ex.الاسم_الرسمي : ex.official_en} · {x('exit_level')} <b>{ex.المستوى}</b> · {ex.إصدار_المواصفات}</p>
    <div className="mi-exit-head"><span className={`mi-exit-badge ${outcome}`} data-testid="mi-exit-outcome">{text}</span>{final && typeof ex.الكلي === 'number' && <span className="mi-exit-total" data-testid="mi-exit-total">{x('exit_total')}: <b>{ex.الكلي}%</b>{grade ? ` · ${x('exit_grade')}: ${grade}` : ''}</span>}</div>
    <ul className="mi-exit-skills">{['listening', 'reading', 'grammar_vocab', 'writing', 'speaking'].map((k) => { const v = sk[k]; if (!v || v.الحالة === 'na') return null; const p = typeof v.النسبة === 'number' ? v.النسبة : null; return <li key={k} data-state={v.الحالة}><span className="mi-exit-sn">{names[k]}</span><span className="mi-exit-bar" aria-hidden="true"><i style={{ width: `${p ?? 0}%` }} /></span><span className="mi-exit-sp">{p === null ? (ar ? 'قيد التصحيح' : 'pending') : `${p}%`}</span></li>; })}</ul>
    {ex.خط_العبور && <p className="mi-exit-growth" data-testid="mi-exit-growth">{ar ? ex.خط_العبور.text_ar : ex.خط_العبور.text_en}</p>}
    {Array.isArray(ex.الوحدات) && ex.الوحدات.length > 0 && <div className="mi-exit-units" data-testid="mi-exit-units">
      <p className="mi-exit-uk">{ar ? 'وحدات المستوى — كما ظهرت في اختبارك' : 'Level units — as they appeared in your exam'}</p>
      <ul className="mi-ustrip" aria-label={ar ? 'شريط الوحدات' : 'Units strip'}>{[...ex.الوحدات].sort((a: any, b: any) => String(a.الرمز).localeCompare(String(b.الرمز))).map((u: any) => <li key={u.الرمز} className={`mi-u ${u.الحالة}`} title={`${ar ? u.الاسم : u.name_en || u.الاسم} · ${u.النسبة}%${u.بعد_الإعادة ? ` → ${u.بعد_الإعادة.النسبة}%` : ''}`} data-state={u.الحالة} data-after={u.بعد_الإعادة ? u.بعد_الإعادة.النسبة : undefined}><span dir="ltr">{String(u.الرمز).split('-')[1]}</span><b>{u.النسبة}%</b>{u.بعد_الإعادة && <em className="mi-u-after" title={ar ? 'بعد الإعادة' : 'after retake'}>→ {u.بعد_الإعادة.النسبة}%</em>}</li>)}</ul>
      {ex.وحدات_بعد_الإعادة && <small className="mi-exit-snote" data-testid="mi-units-after">{ar ? 'السهم = نسبة الوحدة في إعادة المهارة (قبل ← بعد).' : 'Arrow = unit percent in the skill retake (before → after).'}</small>}
      {Array.isArray(ex.وحدات_للمراجعة) && ex.وحدات_للمراجعة.length > 0 && <p className="mi-exit-review" data-testid="mi-exit-review"><b>{ar ? 'وحدات تحتاج مراجعة:' : 'Units to review:'}</b> {ex.وحدات_للمراجعة.map((u: any) => `${ar ? u.الاسم : u.name_en || u.الاسم} (${u.النسبة}%)`).join(' · ')}<br /><small>{ar ? 'ليست جزءًا من الحكم ولا تظهر على الشهادة — بوصلة لمراجعتك قبل المستوى التالي.' : 'Not part of the verdict and not on the certificate — a compass for your review before the next level.'}</small></p>}
    </div>}
    {Array.isArray(ex.جلسة_مراجعة) && ex.جلسة_مراجعة.length > 0 && <div className="mi-exit-sess" data-testid="mi-exit-session">
      {ex.جلسة_مراجعة.map((s: any) => { const d = new Date(s.starts_at); const past = d.getTime() + (s.duration_min || 60) * 60000 < Date.now(); const when = d.toLocaleString(ar ? 'ar-SA' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
        const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Athar//Miaar//AR', 'BEGIN:VEVENT', `UID:${s.id}@athar`, `DTSTART:${d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`, `DURATION:PT${s.duration_min || 60}M`, `SUMMARY:${String(s.title_ar).replace(/[,;]/g, ' ')}`, s.join_url ? `URL:${s.join_url}` : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n'))}`;
        return <p key={s.id} className="mi-exit-sline" data-past={past ? '1' : '0'}><Icon name="calendar" size={14} /> <b>{ar ? 'جلسة مراجعة' : 'Review session'}:</b> {when} <span className="mi-exit-sdur">· {s.duration_min} {ar ? 'دقيقة' : 'min'}</span>{!past && s.join_url && <a className="mi-btn ghost small" href={s.join_url} target="_blank" rel="noopener noreferrer" data-testid="mi-exit-join">{ar ? 'انضمّ' : 'Join'}</a>}{!past && <a className="mi-btn ghost small" href={ics} download={`athar-review-${String(s.id).slice(0, 8)}.ics`}>{ar ? 'أضف إلى التقويم' : 'Add to calendar'}</a>}{past && <span className="mi-exit-sdur">· {ar ? 'انتهت' : 'ended'}</span>}</p>; })}
      <small className="mi-exit-snote">{ar ? 'الجلسة دعم لك قبل «إعادة المهارة» — لا تغيّر نتيجتك الرسمية.' : 'The session supports you before the skill retake — it does not change your official result.'}</small>
    </div>}
    {practice && <PracticeBox practice={practice} ar={ar} />}
    {!final && <p className="mi-exit-note">{x('exit_pending')}</p>}
    {final && outcome === 'conditional' && <p className="mi-exit-note">{x('exit_cond')}{ex.الإعادة?.حتى ? ` (${ar ? 'حتى' : 'until'} ${String(ex.الإعادة.حتى).slice(0, 10)})` : ''}</p>}
    {final && outcome === 'failed' && <p className="mi-exit-note">{x('exit_fail')}</p>}
    {svc?.خارجي && svc?.بطلب_من && <p className="mi-exit-note" data-testid="mi-svc-strip">{x('svc_client')}: <b>{svc.بطلب_من}</b>{svc.بحضور_مراقب ? (ar ? ' · أُدّي بحضور مراقب' : ' · taken under proctor supervision') : ''}</p>}
    {final && outcome === 'passed' && !svc?.محجوبة && <a className="mi-btn" href={`/miaar/certificate/${encodeURIComponent(code)}`} data-testid="mi-exit-cert">{x('exit_cert')}</a>}
    {svc?.خارجي && final && outcome === 'passed' && <a className="mi-btn ghost" href={`/programs?level=${NEXT_OF[String(ex.المستوى)] || ''}`} data-testid="mi-svc-continue">{x('svc_continue')} ({x('svc_next')}: {NEXT_OF[String(ex.المستوى)] || '—'})</a>}
  </section>;
}
/** م10/م11: صندوق «مِران» على بطاقة النتيجة — بعد حكم العبور أو بعد التشخيص («مِران البداية») */
function PracticeBox({ practice, ar }: { practice: any; ar: boolean }) {
  const start = practice.النوع === 'placement';
  return <div className={`mi-exit-practice ${start ? 'start' : ''}`} data-testid="mi-practice" data-kind={practice.النوع || 'exit'}>
      <p><b>{ar ? (start ? 'مِران البداية' : 'مِران') : (start ? 'Miran Start' : 'Miran')}</b> · {practice.انتهت ? (ar ? `انتهت أيام التمرين — أنجزت ${practice.أُنجز} من ${practice.الأيام}` : `Practice days ended — ${practice.أُنجز} of ${practice.الأيام} done`) : (ar ? `خطّة تمرين ${practice.الأيام} يومًا اعتمدها ميسّرك — اليوم ${practice.اليوم} · أنجزت ${practice.أُنجز}` : `A ${practice.الأيام}-day practice plan approved by your trainer — day ${practice.اليوم} · ${practice.أُنجز} done`)}</p>
      <a className="mi-btn" href={practice.الرابط} data-testid="mi-practice-open">{practice.انتهت ? (ar ? 'افتح مرآتك' : 'Open your mirror') : (ar ? 'ابدأ مِران اليوم' : 'Start today’s practice')}</a>
      <small>{ar ? (start ? 'تمرين أول أسبوعين على وحدات مستواك الضعيفة قبل أول درس — لا يغيّر نتيجتك الرسمية.' : 'مِران تدريب لا اختبار — لا يغيّر نتيجتك الرسمية.') : 'Practice, not a test — it does not change your official result.'}</small>
    </div>;
}

const CSS = `
.mi-start-strip{margin:12px 0 0}.mi-exit-practice.start{background:linear-gradient(135deg,#FBF4EE,#FBEDE7);border-color:#F1D9A8}
.mi-exit-practice{margin:10px 0 0;padding:12px 14px;border-radius:12px;background:linear-gradient(135deg,#F3E8EF,#FBEDE7);border:1px solid #BFE1DC;display:grid;gap:8px}.mi-exit-practice p{margin:0;font-size:14px;line-height:1.7}.mi-exit-practice small{color:var(--muted);font-size:12px}.mi-u-after{display:block;font-style:normal;font-size:10px;color:#1F4F4A;font-weight:900}
.mi-exit-sess{margin:10px 0 0;padding:10px 12px;border-radius:12px;background:#FBF4EE;border:1px solid #E9C98A}.mi-exit-sline{margin:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13.5px}.mi-exit-sline[data-past='1']{opacity:.7}.mi-exit-sdur{color:var(--muted);font-size:12.5px}.mi-exit-snote{display:block;margin-top:6px;color:var(--muted);font-size:12px}
.mi-notices{margin:14px 0 6px;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,#FBEDE7,#FBF4EE);border:1px solid #BFE1DC}.mi-notices-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}.mi-notices-head .mi-exit-k{margin:0}.mi-notices-sub{color:#B9544A;font-weight:700}.mi-notices-empty{margin:8px 0 0;color:var(--muted);font-size:13px;line-height:1.7}.mi-notices-list{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:8px}.mi-notices-list li{display:flex;gap:10px;align-items:flex-start;padding:8px 10px;border-radius:10px;background:#fff;border:1px solid #EADFD6}.mi-notices-list li>div{flex:1;min-width:0}.mi-notices-list li b{display:block;font-size:14px}.mi-notices-list li p{margin:2px 0 0;font-size:13px;color:#4A3645;line-height:1.6}.mi-notices-list li small{color:var(--muted);font-size:11px}.mi-notices-ic{font-size:20px;line-height:1}
.mi-exit-units{margin:10px 0 0;padding:10px 12px;border-radius:12px;background:#fff;border:1px solid var(--line)}.mi-exit-uk{margin:0 0 6px;font-size:12.5px;color:var(--muted);font-weight:800}.mi-ustrip{list-style:none;margin:0;padding:0;display:flex;gap:4px;flex-wrap:wrap}.mi-u{display:inline-grid;place-items:center;min-width:46px;padding:4px 6px;border-radius:8px;font-size:11px;font-weight:900;border:1px solid #EADFD6;background:#F6EBE0;color:#4A3645}.mi-u b{font-size:12px}.mi-u.ok{background:#E6F3F1;border-color:#8FD0C8;color:#2F6B66}.mi-u.watch{background:#F1D9A8;border-color:#E9C98A;color:#8A5A1E}.mi-u.weak{background:#FBEDE7;border-color:#F3C4B6;color:#9A3A2A}.mi-exit-review{margin:8px 0 0;font-size:13px;line-height:1.8}.mi-exit-review small{color:var(--muted)}
.mi-rec.gold{background:var(--gold-soft);border-color:var(--gold-line)}.mi-room-invite .mi-next{margin-top:8px}
.mi{--navy:#3A1F36;--ink:#2A1626;--teal:#D4614A;--teal-deep:#1F4F4A;--teal-soft:#FBEDE7;--teal-line:#F6D3C8;--gold:#D9A866;--gold-line:#F1D9A8;--gold-soft:#FBF4EE;--page:#F6EBE0;--line:#EADFD6;--muted:#8E7F8A;--grad:linear-gradient(135deg,#3A1F36 0%,#4A2946 55%,#6A3350 100%);min-height:100vh;color:var(--ink);background:linear-gradient(180deg,#FBF4EE,#FBEDE7);font-family:var(--font-ar,"IBM Plex Sans Arabic"),"Noto Naskh Arabic",system-ui,sans-serif;font-size:17px;line-height:1.6}
.mi *{box-sizing:border-box}.mi a{color:inherit;text-decoration:none}.mi button,.mi input,.mi select{font-family:inherit}
.mi h1,.mi h2,.mi h3{font-weight:900;letter-spacing:0;margin:0}
.mi-large{font-size:20px}.mi-contrast{--navy:#000;--ink:#000;--teal:#1F4F4A;--muted:#222;--grad:linear-gradient(135deg,#000,#1F4F4A)}
.mi-top{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.94);backdrop-filter:blur(8px);border-bottom:1px solid #EADFD6}
.mi-head{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:84px;padding:12px 7vw}
.mi-brandside{display:flex;align-items:flex-end;gap:26px;color:var(--navy)}
.mi-brand{font-size:40px;font-weight:900;line-height:1.05}.mi-brand em{font-style:normal;font-size:14px;font-weight:800;color:var(--muted);margin-inline-start:6px}
.mi-brand small,.mi-mark small{display:block;margin-top:3px;color:var(--muted);font-size:11px;font-weight:700;line-height:1.2}
.mi-mark{font-size:30px;font-weight:900;line-height:1;margin-bottom:6px}
.mi-left{display:flex;align-items:center;gap:10px;flex:none}
.mi-admin{display:inline-flex;border:1px solid #D9CBC2;background:#fff;color:var(--navy);border-radius:12px;padding:8px 12px;font-size:14px;font-weight:800;white-space:nowrap}.mi-admin:hover{border-color:var(--teal);color:var(--teal)}
.mi-pick{position:relative}
.mi-langbtn{display:flex;align-items:center;gap:8px;min-width:148px;border:1px solid #D9CBC2;background:#fff;color:var(--navy);border-radius:12px;padding:8px 12px;font-weight:800;font-size:14px;cursor:pointer}.mi-langbtn svg{width:16px;height:16px;flex:none}
.mi-menu{position:absolute;z-index:40;top:calc(100% + 8px);inset-inline-end:0;width:min(320px,calc(100vw - 28px));max-height:min(68vh,480px);overflow:auto;background:#fff;border:1px solid #EADFD6;border-radius:18px;box-shadow:0 14px 30px rgba(42,22,38,.08);padding:8px}
.mi-menu input{position:sticky;top:0;width:100%;border:0;border-bottom:1px solid #EADFD6;background:#fff;padding:10px 12px;font:inherit;font-weight:700;color:var(--navy);outline:none}
.mi-menu button{display:block;width:100%;text-align:start;border:0;background:transparent;padding:10px 12px;border-radius:10px;cursor:pointer;font-weight:700;font-size:16px;color:var(--navy)}
.mi-menu button[aria-selected="true"],.mi-menu button:hover{background:#FBEDE7;color:var(--teal)}
.mi-kicker{margin:0;color:var(--teal);font-size:12.5px;font-weight:900;letter-spacing:.02em}.mi-kicker.gold{color:var(--gold)}
.mi-rules .mi-rules-card{background:var(--navy);color:#fff;border-radius:16px;padding:16px 18px;margin-bottom:16px}.mi-rules-card dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px 18px;margin:8px 0 0}.mi-rules-card dt{font-size:11px;letter-spacing:.08em;opacity:.75;font-weight:900}.mi-rules-card dd{margin:2px 0 0;font-weight:800;font-size:14px;line-height:1.6}
.mi-rules-meta{display:flex;flex-wrap:wrap;align-items:center;gap:12px;font-size:13px;color:var(--muted);font-weight:800;margin-bottom:8px}.mi-rules-pct{margin-inline-start:auto;font-variant-numeric:tabular-nums;color:var(--teal)}
.mi-rules-box{max-height:46vh;min-height:220px;overflow:auto;border:1px solid var(--line);border-radius:14px;padding:16px 18px;background:#F3E8EF;line-height:1.9;font-size:15px;scroll-behavior:smooth}.mi-rules-box h3{margin:14px 0 6px;font-size:16px;color:var(--navy)}.mi-rules-box h3:first-child{margin-top:0}.mi-rules-box ul{margin:0;padding-inline-start:22px}.mi-rules-box li{margin:4px 0}.mi-rules-box p{margin:6px 0}.mi-rules-end{text-align:center;color:var(--muted);font-size:12px;font-weight:800;margin-top:14px}
.mi-rules-agree{display:flex;gap:10px;align-items:flex-start;margin:14px 0 10px;padding:12px 14px;border:1px solid var(--teal);border-radius:14px;background:#E6F3F1;font-weight:800;line-height:1.6;cursor:pointer}.mi-rules-agree.off{border-color:var(--line);background:#FBF4EE;color:var(--muted);cursor:default}.mi-rules-agree input{width:20px;height:20px;margin-top:3px;flex:0 0 auto}
.mi-note{color:var(--muted);font-size:14px;line-height:1.7;margin:8px 0 0}
.mi-trust{display:flex;align-items:center;gap:8px;margin:10px 0 0;font-size:13px;color:var(--muted);flex-wrap:wrap}.mi-trust i{width:10px;height:10px;border-radius:50%;background:#B3A5AE;flex:none}.mi-trust[data-light=green] i{background:#D4614A}.mi-trust[data-light=yellow] i{background:#D9A866}.mi-trust[data-light=red] i{background:#B9544A}.mi-trust a{color:var(--teal,#D4614A);text-decoration:underline}
.mi-meta{margin:0 0 10px;color:var(--teal);font-size:13px;font-weight:900}
/* hero */
.mi-hero{position:relative;overflow:hidden;display:grid;gap:42px;align-items:center;padding:64px 7vw 72px;background:var(--grad);color:#fff;min-height:calc(100vh - 84px)}
.mi-hero:before{content:"";position:absolute;inset:auto -120px -220px auto;width:620px;height:620px;border-radius:50%;border:60px solid rgba(255,255,255,.05);pointer-events:none}
.mi-hero:after{content:"";position:absolute;inset:auto auto -260px -140px;width:520px;height:520px;border-radius:50%;border:40px solid rgba(217,168,102,.12);pointer-events:none}
.mi-hero>*{position:relative}
.mi-pill{display:inline-flex;align-items:center;margin:0 0 14px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:6px 14px;color:#fff;font-size:13px;font-weight:800}
.mi-hero h1{font-size:clamp(32px,4.4vw,48px);line-height:1.28;margin:10px 0 14px;color:#fff}.mi-hero h1 em{font-style:normal;color:var(--gold)}
.mi-hero p{color:rgba(255,255,255,.85)}.mi-lead{font-size:17px;line-height:1.9;max-width:64ch;margin:0 0 18px}
.mi-rule{margin:0;max-width:64ch;font-size:15px;line-height:1.8;color:rgba(255,255,255,.78)}
.mi-promises{display:flex;gap:22px;flex-wrap:wrap;margin-top:28px}.mi-promises article{display:grid;gap:6px;max-width:200px}
.mi-promises strong{color:var(--gold);font-size:22px;font-weight:900;line-height:1.25}.mi-promises span{color:rgba(255,255,255,.75);font-size:12.5px;line-height:1.55}
.mi-voice{font-size:17px;line-height:1.9;max-width:60ch;margin:0 0 12px}
.mi-invite{display:inline-block;margin:0 0 14px;background:rgba(217,168,102,.16);border:1px solid rgba(217,168,102,.55);border-radius:12px;padding:8px 12px;font-size:13px;font-weight:800;color:#fff}
.mi-invite.light{display:block;background:var(--gold-soft);border-color:var(--gold-line);color:var(--navy);margin:0 0 12px}
.mi-go{display:inline-flex;align-items:center;justify-content:center;gap:8px;margin-top:18px;min-height:44px;background:var(--gold-500,#D9A866);color:var(--navy);border:1px solid var(--gold-500,#D9A866);border-radius:12px;padding:11px 20px;font-weight:900;font-size:15px;cursor:pointer;transition:background-color .15s,transform .12s,box-shadow .15s}.mi-go:hover{background:var(--gold-600,#B8893F);border-color:var(--gold-600,#B8893F);transform:translateY(-1px)}.mi-go:active{background:var(--gold-700,#B8893F);transform:translateY(1px);box-shadow:inset 0 2px 6px rgba(34,16,31,.22)}.mi-go:focus-visible{outline:none;box-shadow:0 0 0 3px #fff,0 0 0 6px var(--teal)}.mi-go:disabled{opacity:.45;cursor:not-allowed}.mi-go>svg:first-child,.mi-next>svg:first-child{width:20px;height:20px;flex:none;border-radius:50%;padding:3px;background:var(--navy);color:#fff;box-sizing:border-box}.mi-go[aria-busy="true"]>svg:first-child{animation:key-spin .9s linear infinite}
.mi-go[aria-busy="true"]{cursor:wait}.mi-go.wide{width:100%;padding:14px 18px;font-size:16px}
.mi-inplace{margin-top:26px;padding-top:22px;border-top:1px solid rgba(255,255,255,.18)}.mi-inplace h2{font-size:clamp(22px,2.6vw,30px);color:#fff;margin:4px 0 10px}
.mi-doors{display:grid;gap:12px;margin-top:8px}
.mi-door{border:1px solid rgba(255,255,255,.45);border-radius:18px;padding:16px 18px;background:transparent;color:#fff;text-align:start;cursor:pointer}
.mi-door strong{display:block;font-size:20px;font-weight:900;margin-bottom:4px}.mi-door span{display:block;color:rgba(255,255,255,.8);font-size:14px;line-height:1.6}
.mi-door:hover,.mi-door[aria-pressed="true"]{background:rgba(255,255,255,.12);border-color:var(--gold)}
.mi-arab{background:#fff;color:var(--navy);border:1px solid #EADFD6;border-radius:18px;padding:18px;margin-top:10px}
.mi-arab.stage{width:100%;background:transparent;color:#fff;border:0;padding:0;box-shadow:none}.mi-arab.stage .mi-q,.mi-arab.stage .mi-q span{color:#fff}
.mi-hero .mi-arab .mi-q,.mi-q{white-space:pre-line;font-family:var(--font-read),"Noto Naskh Arabic","Amiri",serif;font-size:calc(clamp(21px,2.6vw,28px) * var(--read-size,1));line-height:2;margin:0 0 14px;color:var(--navy);font-weight:400} /* «خطّ أَثَر»: نسخ تعليمي بدل الرقعة — المتقدّم غير الناطق يقرأ ما يقرؤه في كتبه */
.mi-lv{font-family:var(--font-ar,"IBM Plex Sans Arabic"),sans-serif;font-size:13px;font-weight:900;color:var(--gold);margin-inline-end:8px}
.mi-opts-arab{display:grid;gap:8px}.mi-opts-arab button{border:1px solid #EADFD6;background:#fff;color:var(--navy);border-radius:12px;padding:12px 14px;font-weight:400;font-family:var(--font-read),"Noto Naskh Arabic",serif;font-size:calc(17px * var(--read-size,1));cursor:pointer;text-align:right}
.mi-opts-arab button:hover,.mi-opts-arab button.on{background:var(--gold);border-color:var(--gold);color:#2A1626}
.mi-sealbox{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.18);border-radius:24px;padding:16px;backdrop-filter:blur(6px)}
.mi-stagehead{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;color:#fff;font-size:13px;font-weight:800}
.mi-dots{display:flex;gap:5px;align-items:center}.mi-dots i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.35)}.mi-dots i.on{width:22px;border-radius:4px;background:var(--gold)}
.mi-now{display:inline-flex;align-items:center;gap:8px}.mi-now i{width:8px;height:8px;border-radius:50%;background:var(--gold)}
.mi-stagecard{border-radius:18px;padding:22px 18px 18px;background:linear-gradient(160deg,#3A1F36,#3A1F36);display:grid;justify-items:center;gap:14px}
.mi-seal{position:relative;width:min(78vw,380px);height:min(78vw,380px)}.mi-hero.open .mi-seal{width:min(62vw,300px);height:min(62vw,300px)}
.mi-ring{position:absolute;left:50%;top:50%;border-radius:50%;border:3px solid #D4614A;transform:translate(-50%,-50%)}
.mi-ring.gold{border-color:var(--gold);transform:translate(-50%,-50%) scale(.2);opacity:0;animation:miMint .7s ease forwards}
@keyframes miMint{to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.mi-core{position:absolute;left:50%;top:50%;width:140px;height:140px;transform:translate(-50%,-50%);border:1px solid var(--gold);border-radius:50%;background:var(--gold);color:var(--navy);font-weight:900;line-height:1.15;cursor:pointer;padding:8px;box-shadow:0 8px 18px rgba(42,22,38,.25)}
.mi-core:focus-visible,.mi-door:focus-visible,.mi-opts-arab button:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
.mi-cap{margin:12px 0 2px;text-align:center;color:rgba(255,255,255,.78);font-size:13px;line-height:1.7}
.mi-skill{display:block;margin:0 0 8px;color:var(--gold);font-size:12px;font-weight:900}
.mi-after{margin:0;color:#fff;font-weight:800;text-align:center;line-height:1.7}
.mi-scale{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 4px}.mi-sc{min-width:44px;text-align:center;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:4px 10px;font-weight:900;font-size:12.5px;color:rgba(255,255,255,.75);letter-spacing:.02em;transition:background-color .25s,color .25s,transform .25s}.mi-sc.done{border-color:var(--gold);color:var(--gold)}.mi-sc.on{background:var(--gold);border-color:var(--gold);color:#2A1626;transform:scale(1.08)}
.mi-door small{display:block;margin-top:8px;color:var(--gold);font-weight:800;font-size:12px;letter-spacing:.02em}
.mi-opts-arab.two{grid-template-columns:1fr 1fr}.mi-opts-arab button.right{background:#BFE1DC;border-color:#D4614A;color:#1F4F4A}.mi-opts-arab button.wrong{background:#FBEDE7;border-color:#D4614A;color:#9A3A2A}.mi-opts-arab button.dim{opacity:.55}
.mi-samplefb{margin:10px 0 0;font-size:13.5px;font-weight:800;color:#9A3A2A}.mi-samplefb.ok{color:#1F4F4A}
.mi-teaser{width:100%;display:grid;justify-items:center;gap:6px;text-align:center;padding:14px 12px;border:1px solid rgba(217,168,102,.6);border-radius:16px;background:rgba(217,168,102,.08)}.mi-teaser span{color:var(--gold);font-weight:800;font-size:12.5px;letter-spacing:.04em}.mi-teaser b{font-size:40px;line-height:1;color:#fff;font-weight:900}.mi-teaser p{margin:0;color:rgba(255,255,255,.85);font-size:13px;line-height:1.7;max-width:46ch}.mi-go.small{min-height:40px;padding:6px 14px;font-size:14px;margin-top:6px}
.mi-sealbox .mi-err{color:#F3C4B6;margin:8px 0 0;font-weight:800;font-size:13px}
/* العنوان النابض */
.mi-flash{position:relative}.mi-flash h1.live{animation:miFlash .9s cubic-bezier(.2,.8,.2,1) both}
@keyframes miFlash{from{opacity:0;transform:translateY(10px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
.mi-flash-dots{display:flex;gap:8px;margin:2px 0 10px}.mi-flash-dots button{width:22px;height:6px;border:0;border-radius:3px;background:rgba(255,255,255,.28);cursor:pointer;padding:0;transition:background .3s,width .3s}.mi-flash-dots button.on{background:var(--gold);width:34px}.mi-flash-dots button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
/* شريط الأثر */
.mi-ticker{display:flex;align-items:center;gap:0;background:var(--navy);color:#EADFD6;border-bottom:1px solid rgba(217,168,102,.35);font-size:13.5px;font-weight:700;min-height:38px}
.mi-ticker-k{flex:none;display:flex;align-items:center;gap:8px;padding:0 16px 0 7vw;color:var(--gold);font-weight:900;letter-spacing:.02em;white-space:nowrap}[dir=rtl] .mi-ticker-k{padding:0 7vw 0 16px}.mi-ticker-k i{width:8px;height:8px;border-radius:50%;background:#5EA8A0;box-shadow:0 0 0 0 rgba(94,168,160,.7);animation:miPing 1.8s infinite}
@keyframes miPing{70%{box-shadow:0 0 0 7px rgba(94,168,160,0)}100%{box-shadow:0 0 0 0 rgba(94,168,160,0)}}
.mi-ticker-view{flex:1;overflow:hidden;min-width:0;mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
.mi-ticker-track{display:flex;width:max-content;padding-inline-start:40px;animation:miTickRtl linear infinite}[dir=ltr] .mi-ticker-track{animation-name:miTickLtr}
.mi-ticker-row{display:flex;flex:none}.mi-ticker-item{white-space:nowrap;padding:0 26px;border-inline-end:1px solid rgba(217,168,102,.45)}
@keyframes miTickRtl{from{transform:translateX(0)}to{transform:translateX(50%)}}@keyframes miTickLtr{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.mi-ticker:hover .mi-ticker-track,.mi-ticker:focus-within .mi-ticker-track,.mi-ticker.paused .mi-ticker-track{animation-play-state:paused}
.mi-ticker-btn{flex:none;margin:0 10px 0 7vw;width:30px;height:26px;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:transparent;color:#fff;font-size:10px;cursor:pointer}[dir=rtl] .mi-ticker-btn{margin:0 10px 0 7vw}[dir=ltr] .mi-ticker-btn{margin:0 7vw 0 10px}.mi-ticker-btn:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.mi-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
/* الختم الناطق */
.mi-hero .mi-stagecard p.mi-bubble{position:relative;width:100%;box-sizing:border-box;margin:10px 0 0;padding:10px 16px;border-radius:16px;background:#fff;color:var(--navy);font-weight:900;font-size:15px;line-height:1.6;text-align:center;box-shadow:0 10px 26px rgba(34,16,31,.3)}
.mi-bubble::before{content:"";position:absolute;top:-8px;left:50%;width:16px;height:16px;transform:translateX(-50%) rotate(45deg);background:#fff;border-radius:3px}
.mi-bubble.pop{animation:miPop .5s cubic-bezier(.2,.9,.3,1.3) both}@keyframes miPop{from{opacity:0;transform:scale(.86) translateY(6px)}to{opacity:1;transform:none}}
.mi-sealvoice{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;border:1px solid rgba(217,168,102,.5);background:transparent;color:#D9CBC2;cursor:pointer}.mi-sealvoice.on{background:var(--gold);color:var(--navy)}.mi-sealvoice:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.mi-flash h1.live,.mi-bubble.pop,.mi-ticker-k i{animation:none}.mi-ticker-track{animation:none;flex-wrap:wrap;width:auto}.mi-ticker-row[aria-hidden=true]{display:none}.mi-ticker-view{mask-image:none;-webkit-mask-image:none}}
/* ===== V3 «واجهة الوعد الواحد» — فاتح يتنفّس + كحلي أَثَر + ذهب الوعد ===== */
.mi-v3hero{display:grid;grid-template-columns:1.08fr .92fr;gap:40px;align-items:start;padding:44px 7vw 36px;background:radial-gradient(900px 500px at 85% -10%,rgba(212,97,74,.10),transparent 60%),radial-gradient(700px 400px at 0% 100%,rgba(217,168,102,.12),transparent 60%),#fff;color:var(--ink,#2A1626)}
.mi-v3pill{display:inline-flex;gap:10px;align-items:center;border:1px solid rgba(212,97,74,.35);background:rgba(212,97,74,.07);color:var(--teal);border-radius:999px;padding:6px 14px;font-weight:800;font-size:13px;margin:0 0 14px}.mi-v3pill i{width:8px;height:8px;border-radius:50%;background:#3F7F79}
.mi-v3hero h1{font-size:clamp(28px,3.4vw,44px);line-height:1.3;margin:0 0 10px;color:var(--navy);font-weight:900}.mi-v3hero h1 em{font-style:normal;color:var(--gold)}
.mi-v3lead{font-size:17px;color:#4A3645;margin:0 0 16px;max-width:560px;line-height:1.8}
.mi-v3bul{list-style:none;padding:0;margin:0 0 20px;display:grid;gap:9px}.mi-v3bul li{display:flex;gap:12px;align-items:center;font-weight:800;font-size:15.5px;color:#3A2634}.mi-v3bul i{flex:none;width:30px;height:30px;border-radius:9px;background:rgba(217,168,102,.18);color:var(--navy);display:grid;place-items:center;font-style:normal;font-size:14px;font-weight:900}
.mi-v3cta{display:flex;align-items:center;gap:18px;flex-wrap:wrap}.mi-v3cta .mi-go{margin-top:0;font-size:17px;padding:13px 26px;box-shadow:0 10px 24px rgba(217,168,102,.35)}
.mi-v3link{border:0;background:transparent;color:var(--navy);font:inherit;font-weight:900;cursor:pointer;text-decoration:underline;text-underline-offset:5px;text-decoration-color:var(--gold);padding:6px 2px}.mi-v3link:focus-visible{outline:2px solid var(--gold);outline-offset:3px;border-radius:6px}
.mi-v3proof{margin:14px 0 0;display:flex;align-items:center;gap:10px;color:#5C4858;font-size:13px;font-weight:700}.mi-v3av{display:flex}.mi-v3av i{width:26px;height:26px;border-radius:50%;border:2px solid #fff;background:linear-gradient(135deg,#D4614A,#3A1F36);margin-inline-end:-8px;display:inline-block}
.mi-v3stats{display:flex;gap:12px;margin-top:20px;flex-wrap:wrap}.mi-v3stats div{min-width:112px;border:1px solid #EADFD6;border-radius:14px;padding:10px 14px;background:#fff;text-align:center;box-shadow:0 8px 20px rgba(42,22,38,.05)}.mi-v3stats b{display:block;font-size:24px;color:var(--teal);line-height:1.15}.mi-v3stats span{font-size:12px;color:#8E7F8A;font-weight:800}
/* المشهد ثلاثي الأبعاد */
.mi-v3vis{position:relative}
.mi-scene{position:relative;perspective:1200px;min-height:470px}
.mi-flip{position:relative;transform-style:preserve-3d;transition:transform .9s cubic-bezier(.2,.8,.2,1);display:grid;transform:rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg))}
.mi-flip.on{transform:rotateY(180deg)}.mi-scene.flat .mi-flip{transition:none;transform:none}.mi-scene.flat .mi-flip.on{transform:none}
.mi-face{grid-area:1/1;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.mi-face.mi-stage{transform:rotateY(180deg)}.mi-scene.flat .mi-face.mi-stage{transform:none;display:none}.mi-scene.flat .mi-flip.on .mi-face.mi-stage{display:grid}.mi-scene.flat .mi-flip.on .mi-face.mi-cert{display:none}
.mi-cert{width:min(100%,400px);margin:0 auto;background:#fff;border:1px solid #EADFD6;border-radius:18px;box-shadow:0 30px 60px rgba(42,22,38,.18);padding:22px 24px;color:var(--navy);transform:rotateZ(-3deg) translateZ(30px);animation:miFloat 6s ease-in-out infinite}
@keyframes miFloat{0%,100%{transform:rotateZ(-3deg) translateZ(30px) translateY(0)}50%{transform:rotateZ(-3deg) translateZ(30px) translateY(-8px)}}
.mi-certk{display:flex;justify-content:space-between;font-size:11px;color:var(--gold);font-weight:900;letter-spacing:.04em}.mi-certk em{font-style:normal;color:#B3A5AE}
.mi-cert h3{margin:4px 0 2px;font-size:20px}.mi-certwho{color:#8E7F8A;font-size:13px;margin:0 0 12px}
.mi-certlvl{display:flex;align-items:center;gap:16px}.mi-certbig{width:84px;height:84px;border-radius:50%;background:conic-gradient(var(--gold) 0 72%,#EADFD6 72% 100%);display:grid;place-items:center;flex:none}.mi-certbig b{width:66px;height:66px;border-radius:50%;background:#fff;display:grid;place-items:center;font-size:26px}
.mi-certsk{flex:1;display:grid;gap:6px;font-size:12px;font-weight:800;color:#4A3645}.mi-certsk div{display:flex;justify-content:space-between;align-items:center;gap:8px}.mi-certbar{width:110px;height:6px;border-radius:3px;background:#EADFD6;position:relative;overflow:hidden}.mi-certbar i{position:absolute;inset:0 0 0 auto;border-radius:3px;background:var(--teal)}[dir=ltr] .mi-certbar i{inset:0 auto 0 0}
.mi-certfoot{margin-top:14px;display:flex;justify-content:space-between;align-items:center;border-top:1px dashed #EADFD6;padding-top:10px;font-size:11px;color:#8E7F8A;font-weight:800;gap:10px}
.mi-qr{flex:none;width:46px;height:46px;fill:var(--navy);background:#fff;padding:2px;border:1px solid #EADFD6;border-radius:4px}
.mi-face.mi-stage{border-radius:18px;padding:18px;background:linear-gradient(160deg,#3A1F36,#3A1F36);display:grid;gap:12px;color:#fff;min-height:320px;align-content:start}
.mi-face.mi-stage .mi-stagehead{margin:0}.mi-face.mi-stage .mi-bubble{margin:0}
.mi-sealwrap{position:absolute;inset-inline-start:-6px;bottom:-26px;width:210px;text-align:center;transform:translateZ(60px)}
.mi-sealwrap .mi-seal{width:190px;height:190px;margin:0 auto;border-radius:50%;background:linear-gradient(160deg,#3A1F36,#3A1F36);box-shadow:0 24px 50px rgba(42,22,38,.32)}
.mi-sealwrap .mi-ring{border-width:2px}.mi-sealwrap .mi-core{width:84px;height:84px;padding:6px;font-size:13px;line-height:1.2}
.mi-sealwrap small{display:block;margin-top:8px;font-size:12.5px;font-weight:900;color:var(--navy)}
.mi-scene.live .mi-sealwrap{position:static;transform:none;margin:14px auto 0;width:150px}.mi-scene.live .mi-sealwrap .mi-seal{width:140px;height:140px}.mi-scene.live .mi-sealwrap .mi-core{width:64px;height:64px;font-size:11px}.mi-scene.live .mi-face.mi-stage{min-height:380px}
.mi-scale.v3{margin:46px 0 0;gap:6px}.mi-scale.v3 .mi-sc{flex:1;min-width:0;position:relative;padding:8px 0;border-radius:10px;background:#FBF4EE;border:1px solid #EADFD6;color:var(--navy);font-weight:900;font-size:14px;transition:background .4s,color .4s}
.mi-scale.v3 .mi-sc.on{background:var(--navy);color:#fff;border-color:var(--navy)}.mi-scale.v3 .mi-sc.done{border-color:var(--gold)}.mi-scale.v3 .mi-sc em{position:absolute;top:100%;left:50%;transform:translateX(-50%);font-style:normal;font-size:10px;color:var(--gold);white-space:nowrap;font-weight:900}
/* الأقسام */
.mi-v3sec{padding:44px 7vw 8px;background:#fff;color:var(--ink,#2A1626)}.mi-v3sec h2{font-size:clamp(24px,2.8vw,32px);color:var(--navy);margin:2px 0 6px}.mi-v3sec .mi-note{color:#8E7F8A;margin:0}
.mi-v3steps{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:22px}.mi-v3step{border:1px solid #EADFD6;border-radius:18px;padding:22px;background:#fff;box-shadow:0 10px 28px rgba(42,22,38,.05);transition:transform .3s}.mi-v3step:hover{transform:translateY(-4px)}.mi-v3step b{width:44px;height:44px;border-radius:12px;background:var(--navy);color:var(--gold);display:grid;place-items:center;font-size:20px;font-weight:900;margin-bottom:10px}.mi-v3step h3{margin:0 0 6px;font-size:19px;color:var(--navy)}.mi-v3step p{margin:0;color:#5C4858;font-size:14.5px}
.mi-guide{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:20px;padding:12px 16px;border:1px dashed rgba(217,168,102,.7);border-radius:14px;background:rgba(217,168,102,.06);font-size:13.5px;font-weight:800;color:var(--navy)}.mi-gq{color:#8E7F8A}.mi-gopt{padding:5px 12px;border-radius:999px;border:1px solid #EADFD6;background:#fff;color:var(--navy);font:inherit;font-weight:800;cursor:pointer}.mi-gopt.on{background:var(--navy);color:#fff;border-color:var(--navy)}.mi-gopt:focus-visible{outline:2px solid var(--gold);outline-offset:2px}.mi-gres{margin-inline-start:auto;color:var(--teal)}
.mi-doors.v3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:18px}
.mi-doors.v3 .mi-door,.mi-door-x{position:relative;display:grid;align-content:start;gap:6px;text-align:start;border:2px solid #EADFD6;border-radius:20px;padding:20px;background:#fff;color:var(--navy);cursor:pointer;font:inherit;transition:transform .3s,box-shadow .3s,border-color .3s;min-height:200px}
.mi-doors.v3 .mi-door:hover{transform:translateY(-4px);box-shadow:0 18px 40px rgba(42,22,38,.10)}.mi-doors.v3 .mi-door.rec{border-color:var(--gold);background:linear-gradient(180deg,#fff,rgba(217,168,102,.08))}.mi-doors.v3 .mi-door[aria-pressed=true]{border-color:var(--navy);box-shadow:0 0 0 3px rgba(42,22,38,.12)}
.mi-doors.v3 .mi-door strong{font-size:19px;line-height:1.3}.mi-doors.v3 .mi-door small{color:var(--teal);font-weight:900;font-size:12.5px}.mi-doors.v3 .mi-door span{color:#5C4858;font-size:14px;font-weight:600}.mi-doors.v3 .mi-door .mi-dbtn,.mi-door-x .mi-dbtn{display:inline-block;justify-self:start;margin-top:auto;border:1.5px solid var(--navy);color:var(--navy);border-radius:10px;padding:7px 16px;font-weight:900;font-size:14px;background:#fff}.mi-doors.v3 .mi-door.rec .mi-dbtn{background:var(--navy);color:#fff}
.mi-dic{width:40px;height:40px;border-radius:12px;background:rgba(42,22,38,.08);color:var(--navy);display:grid;place-items:center;font-size:20px;font-style:normal;margin-bottom:4px}.mi-door.rec .mi-dic{background:var(--gold)}
.mi-tag{display:inline-block;background:var(--gold);color:var(--navy);font-size:11px;font-weight:900;border-radius:6px;padding:1px 8px;margin-inline-start:8px;vertical-align:middle;font-style:normal}
.mi-door-x{cursor:default;color:var(--navy)}.mi-door-x strong{font-size:19px}.mi-door-x small{color:var(--teal);font-weight:900;font-size:12.5px}.mi-door-x span{color:#5C4858;font-size:14px}.mi-door-x.org{background:#FBF4EE}
.mi-chips{display:flex;gap:6px}.mi-chips span{flex:1;text-align:center;padding:6px 0;border-radius:8px;border:1px solid #EADFD6;font-weight:900;font-size:13px;color:#B3A5AE;background:#fff}
.mi-code{display:flex;gap:8px;margin-top:auto}.mi-code input{flex:1;min-width:0;border:1px solid #EADFD6;border-radius:10px;padding:8px 12px;font:inherit;font-size:13px}.mi-code input:focus-visible{outline:2px solid var(--gold)}.mi-code .mi-dbtn{cursor:pointer;font:inherit}
.mi-v3sample{margin-top:28px;padding:22px;border:1px solid #EADFD6;border-radius:20px;background:#FBF4EE}.mi-v3sample .mi-voice{color:#5C4858;margin:0 0 8px}.mi-v3sample .mi-go{margin-top:14px}
.mi-v3bands{display:flex;gap:10px;margin-top:20px;font-size:13px;font-weight:900;flex-wrap:wrap}.mi-v3bands span{flex:1;text-align:center;padding:7px 10px;border-radius:10px;white-space:nowrap}.mi-v3bands .basic{background:rgba(212,97,74,.1);color:var(--teal)}.mi-v3bands .independent{background:rgba(217,168,102,.16);color:#8A5A1E}.mi-v3bands .proficient{background:rgba(42,22,38,.1);color:var(--navy)}
.mi-levels.v3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:16px;padding:0;perspective:1200px}
.mi-levels.v3 .mi-level{display:block;background:transparent;border:0;padding:0;min-height:230px}
.mi-lvflip{position:relative;display:grid;width:100%;height:100%;min-height:230px;border:0;background:transparent;padding:0;font:inherit;text-align:start;cursor:pointer;transform-style:preserve-3d;transition:transform .7s cubic-bezier(.2,.8,.2,1)}.mi-level.open .mi-lvflip{transform:rotateY(180deg)}.mi-lvflip:focus-visible{outline:2px solid var(--gold);outline-offset:4px;border-radius:16px}
.mi-lvface{grid-area:1/1;backface-visibility:hidden;-webkit-backface-visibility:hidden;border:1px solid #EADFD6;border-radius:16px;padding:18px;background:#fff;color:var(--navy);box-shadow:0 10px 28px rgba(42,22,38,.05)}.mi-lvface.back{transform:rotateY(180deg);background:linear-gradient(160deg,#3A1F36,#3A1F36);color:#fff;border-color:transparent}
.mi-lvface .mi-lvcode{display:flex;align-items:center;gap:8px}.mi-lvface .mi-lvcode b{display:inline-block;font-weight:900;font-size:14px;padding:3px 10px;border-radius:8px;background:rgba(212,97,74,.1);color:var(--teal)}.mi-level.independent .mi-lvcode b{background:rgba(217,168,102,.16);color:#8A5A1E}.mi-level.proficient .mi-lvcode b{background:rgba(42,22,38,.1);color:var(--navy)}.mi-lvface.back .mi-lvcode b{background:var(--gold);color:var(--navy)}.mi-lvface .mi-lvcode small{color:#8E7F8A;font-weight:700;font-size:12px}.mi-lvface.back .mi-lvcode small{color:#D9CBC2}
.mi-lvface h3{margin:10px 0 4px;font-size:17px}.mi-lvface h3 small{color:#8E7F8A;font-weight:700;font-size:12px;margin-inline-start:6px}.mi-lvface .mi-lvcan{margin:0;font-size:13.5px;color:#5C4858;line-height:1.7}
.mi-lvface .mi-lvline{margin:12px 0 8px;font-weight:800;color:#EADFD6;font-size:14px}.mi-levels.v3 .mi-lvface.back .mi-specimen{margin:0;padding:10px 12px;border:1px solid rgba(217,168,102,.45);border-radius:12px;background:rgba(255,255,255,.08);font-family:var(--font-read),"Noto Naskh Arabic",serif;font-size:calc(18px * var(--read-size,1));line-height:2;font-size:21px;color:#fff;line-height:1.9;box-shadow:none}.mi-lvface .mi-specimen small{display:block;font-family:inherit;font-size:10px;color:var(--gold);letter-spacing:.06em}
.mi-finale.v3{margin:36px 7vw 56px;border-radius:28px;padding:44px}.mi-finale.v3 .mi-go{margin-top:16px}
@media (max-width:980px){.mi-v3hero{grid-template-columns:1fr}.mi-v3steps,.mi-doors.v3,.mi-levels.v3{grid-template-columns:1fr}.mi-scene{min-height:0}.mi-sealwrap{position:static;transform:none;margin:14px auto 0}.mi-scale.v3{margin-top:16px}.mi-v3bands span{white-space:normal}}
@media (prefers-reduced-motion:reduce){.mi-cert{animation:none}.mi-flip,.mi-lvflip,.mi-v3step,.mi-doors.v3 .mi-door{transition:none}}

/* bands below hero */
.mi-inner{padding:48px 7vw 8px}.mi-inner h2{font-size:clamp(26px,3.4vw,38px);color:var(--navy);margin:6px 0 10px;line-height:1.35}
.mi-split{display:grid;gap:28px;align-items:center}
.mi-panel{background:#fff;border:1px solid var(--line);border-radius:18px;padding:22px;color:#4A3645;line-height:1.85;box-shadow:0 10px 28px rgba(42,22,38,.06)}.mi-panel p{margin:0}
.mi-lvhead{padding-top:40px}.mi-lvhead .mi-note{max-width:78ch}
.mi-levels{padding:18px 7vw 40px;display:grid;gap:22px}
.mi-bandrow{display:grid;gap:10px}
.mi-bandhead{display:flex;align-items:baseline;gap:12px;padding:0 4px}.mi-bandhead b{font-size:18px;font-weight:900;color:var(--navy)}.mi-bandhead span{font-size:12px;font-weight:900;color:var(--gold);direction:ltr}
.mi-bandrow.basic .mi-lvcode b{background:var(--teal)}.mi-bandrow.independent .mi-lvcode b{background:var(--navy)}.mi-bandrow.proficient .mi-lvcode b{background:#8A5A1E}
.mi-level{display:grid;grid-template-columns:110px 1fr minmax(220px,.9fr);gap:8px 18px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px 18px;box-shadow:0 6px 18px rgba(42,22,38,.05)}
.mi-lvcode{display:grid;gap:6px;justify-items:center;text-align:center}.mi-lvcode b{display:grid;place-items:center;width:84px;height:56px;border-radius:14px;color:#fff;font-size:28px;font-weight:900}.mi-lvcode small{color:var(--muted);font-size:11px;font-weight:800;line-height:1.3;direction:ltr}
.mi-lvbody h3{font-size:17px;color:var(--navy);margin:0 0 4px}.mi-lvdesc{margin:0 0 6px;display:inline-block;border-radius:999px;background:var(--gold-soft);border:1px solid var(--gold-line);color:#8A5A1E;padding:2px 10px;font-size:12px;font-weight:900}
.mi-lvcan{margin:0;color:#4A3645;font-size:15px;line-height:1.7}.mi-lvcan span{display:block;color:var(--teal);font-size:11.5px;font-weight:900}
.mi-lvline{margin:6px 0 0;color:var(--muted);font-size:13.5px;line-height:1.6}
.mi-specimen{margin:0;background:var(--gold-soft);border:1px solid var(--gold-line);border-radius:16px;padding:12px 14px;font-family:var(--font-read),"Noto Naskh Arabic",serif;line-height:2;font-size:clamp(20px,1.8vw,26px);line-height:1.6;color:var(--navy)}
.mi-specimen small{display:block;font-family:var(--font-ar,"IBM Plex Sans Arabic"),sans-serif;font-size:11px;font-weight:900;color:#8A5A1E;margin-bottom:2px}
.mi-band{background:var(--grad);color:#fff;padding:34px 7vw 48px}.mi-band h1{font-size:clamp(28px,4vw,44px);line-height:1.3;margin:8px 0;color:#fff}.mi-band h2{font-size:clamp(24px,3vw,34px);color:#fff;margin:6px 0 10px}.mi-band p{color:rgba(255,255,255,.85)}
.mi-band .mi-lead{margin:0}
.mi-finale{padding:56px 7vw 64px}.mi-tools{display:grid;gap:10px}
.mi-tool{background:#fff;color:var(--navy);border:1px solid #EADFD6;border-radius:18px;padding:14px 16px;box-shadow:0 10px 28px rgba(42,22,38,.06)}.mi-tool strong{display:block;color:var(--navy)!important;font-size:17px;font-weight:900;margin-bottom:4px}.mi-tool span{display:block;line-height:1.6;color:#8E7F8A;font-size:14px}
.mi-tool:hover{border-color:var(--gold)}
/* cards / forms */
.mi-wrap{max-width:1000px;margin:-28px auto 48px;padding:0 18px;position:relative}.mi-wrap.narrow{max-width:760px}
.mi-card{background:#fff;border:1px solid var(--line);border-radius:22px;padding:26px;box-shadow:0 2px 6px rgba(42,22,38,.05),0 10px 28px rgba(42,22,38,.06)}
.mi-card h3{font-size:16px;color:var(--navy);margin:16px 0 8px}
.mi-back{border:0;background:transparent;color:var(--navy);font-weight:800;font-size:15px;cursor:pointer;padding:0 0 10px}
.mi-grid1{display:grid;gap:14px}.mi-two{display:grid;gap:14px}
.mi label,.mi-label{display:block;margin-bottom:6px;color:#4A3645;font-size:14px;font-weight:800}.mi label small{color:var(--muted);font-weight:700}
.mi input,.mi select{width:100%;border:1px solid #D9CBC2;border-radius:14px;background:#fff;color:var(--navy);padding:13px 14px;font:inherit;font-weight:700;outline:none;margin-top:6px}
.mi input:focus,.mi select:focus{border-color:var(--teal);box-shadow:0 0 0 3px rgba(212,97,74,.18)}
.mi-yes{display:flex;gap:8px}.mi-yes button{flex:1;border:1px solid #D9CBC2;background:#fff;color:#4A3645;border-radius:14px;padding:12px;font-weight:800;cursor:pointer}.mi-yes button.on{border-color:var(--teal);background:var(--teal-soft);color:var(--teal-deep)}
.mi-access{border:1px dashed var(--gold-line);background:var(--gold-soft);border-radius:16px;padding:12px 14px;margin:0}.mi-access legend{padding:0 6px;color:#8A5A1E;font-weight:900;font-size:13px}.mi-access .mi-muted{margin:0 0 8px}
.mi-row{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-top:6px}.mi-row .mi-label{margin:0}
.mi-radio{display:inline-flex !important;align-items:center;gap:6px;margin:0 !important;font-weight:700 !important;color:var(--navy) !important}.mi-radio input{width:auto;margin:0;padding:0}
.mi-alert{margin:14px 0 0;border:1px solid #F3C4B6;background:#FBEDE7;color:#B9544A;border-radius:14px;padding:12px 14px;font-weight:800;line-height:1.6}
.mi-alert.soft{border-color:var(--gold-line);background:var(--gold-soft);color:var(--navy)}
.mi-err{color:#B9544A;font-weight:800;margin:8px 0}
.mi-link{border:0;background:transparent;color:var(--teal);font-weight:800;cursor:pointer;text-decoration:underline;text-underline-offset:3px;padding:6px 0;font-size:14px}
.mi-result-dark{border-radius:22px;padding:22px;color:#fff;background:linear-gradient(135deg,#3A1F36,#3A1F36)}.mi-result-dark strong{display:block;margin-top:8px;font-size:34px}.mi-result-dark p{margin:8px 0 0;color:#E2CBDA;line-height:1.8}
.mi-touch{margin:14px 0 0;border:1px solid var(--line);border-radius:22px;background:#fff;padding:18px;color:var(--navy);font-weight:800;line-height:1.9}
/* test runner */
.mi-test{padding-bottom:48px}
.mi-tbar{position:sticky;top:84px;z-index:15;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 7vw;background:rgba(255,255,255,.94);backdrop-filter:blur(8px);border-bottom:1px solid #EADFD6}
.mi-levels-strip{display:flex;gap:6px;direction:ltr}.mi-levels-strip span{display:grid;place-items:center;min-width:36px;height:28px;border-radius:8px;border:1px solid #EADFD6;background:#fff;color:#B3A5AE;font-size:12px;font-weight:900}
.mi-levels-strip .done{background:var(--teal-soft);color:var(--teal-deep);border-color:var(--teal-line)}.mi-levels-strip .now{background:var(--navy);color:#fff;border-color:var(--navy)}.mi-levels-strip .skip{opacity:.45}
.mi-tools-row{margin-inline-start:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.mi-paper{font-size:22px;font-weight:900;color:#fff;min-width:38px;justify-content:center;border:0}.mi-paper.a{background:#D4614A}.mi-paper.b{background:#D9A866;color:#5C3B12}
.mi-tpill{display:inline-flex;align-items:center;gap:6px;border:1px solid #EADFD6;background:#fff;color:var(--navy);border-radius:999px;padding:7px 12px;font-size:12px;font-weight:800}.mi-tpill b{color:var(--teal)}.mi-tpill.low{background:#FBEDE7;color:#B9544A;border-color:#F3C4B6}
.mi-progress{height:4px;background:#EADFD6}.mi-progress span{display:block;height:100%;background:var(--teal);transition:width .3s}
.mi-simple{max-width:1100px;margin:14px auto 0;padding:10px 18px;background:var(--gold-soft);border:1px solid var(--gold-line);border-radius:12px;color:var(--navy);font-weight:800}
.mi-main{display:grid;gap:18px;max-width:1100px;margin:0 auto;padding:22px 18px 10px}
@media(min-width:980px){.mi-main.pass{grid-template-columns:minmax(280px,2fr) minmax(0,3fr);align-items:start}.mi-read{position:sticky;top:150px}}
.mi-read,.mi-qcard{background:#fff;border:1px solid var(--line);border-radius:22px;box-shadow:0 2px 6px rgba(42,22,38,.05),0 10px 28px rgba(42,22,38,.06);overflow:hidden}
.mi-qcard{padding:26px}.mi-qcard.mark{border-color:var(--gold);box-shadow:0 0 0 4px rgba(217,168,102,.16)}
.mi-read-h{display:flex;gap:10px;align-items:center;padding:16px 18px;color:#fff;background:var(--grad)}.mi-read-h p{margin:0}.mi-read-h strong{display:block}.mi-read-h small{color:rgba(255,255,255,.75)}
.mi-read-b{padding:18px 20px;color:#2A1626;font-size:18px;line-height:1.9}.mi-text{margin:0;white-space:pre-line}
.mi-tags{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:16px}
.mi-skilltag{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:800;border:1px solid var(--teal-line);background:var(--teal-soft);color:var(--teal-deep)}
.mi-skilltag.read{background:#FBF4EE;border-color:#EADFD6;color:var(--navy)}.mi-skilltag.listen{background:var(--gold-soft);border-color:var(--gold-line);color:var(--navy)}
.mi-leveltag{border-radius:999px;background:var(--navy);color:#fff;padding:5px 10px;font-size:12px;font-weight:900}
.mi-flag{border-radius:999px;background:var(--gold);color:#2A1626;padding:5px 10px;font-size:12px;font-weight:900}
.mi-count{margin-inline-start:auto;color:var(--muted);font-size:12px;font-weight:800}
.mi-qtext{margin:0 0 18px;color:#2A1626;font-size:clamp(22px,2.4vw,28px);line-height:1.8;font-weight:800;white-space:pre-line}
.mi-stim{display:block;max-width:100%;max-height:260px;border-radius:14px;border:1px solid var(--line);margin:0 0 14px}
.mi-opts{display:grid;gap:10px}.mi-opts.pics{grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}
.mi-opt{display:flex;align-items:center;gap:12px;width:100%;text-align:start;border:1px solid #EADFD6;background:#fff;border-radius:16px;padding:14px;cursor:pointer;color:#4A3645;font-weight:400;font-family:var(--font-read),"Noto Naskh Arabic",serif;font-size:calc(17px * var(--read-size,1));line-height:1.9}.mi-opt .mi-letter{font-family:var(--font-ar);font-weight:700}
.mi-opt.on{border-color:var(--teal);background:var(--teal-soft);color:var(--teal-deep)}.mi-opt img{max-width:100%;max-height:140px;border-radius:10px}
.mi-letter{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;flex:none;background:var(--teal-soft);color:var(--teal);font-weight:900}.mi-opt.on .mi-letter{background:var(--teal);color:#fff}
.mi-check{margin-inline-start:auto;display:grid;place-items:center;width:28px;height:28px;border-radius:999px;border:1px solid #EADFD6;background:#fff;flex:none;font-size:13px}.mi-opt.on .mi-check{background:var(--teal);border-color:var(--teal);color:#fff}
.mi-tfoot{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-top:18px;padding-top:16px;border-top:1px solid #EADFD6}
.mi-hint{max-width:42ch;color:var(--muted);font-size:12px;line-height:1.6;margin:0}
.mi-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.mi-tfoot .mi-actions{margin:0}
.mi-defer,.mi-next{border-radius:12px;padding:13px 18px;font-weight:900;cursor:pointer;display:inline-flex;align-items:center;gap:8px;font-size:15px}
.mi-defer{border:1px solid #EADFD6;background:#fff;color:var(--navy)}.mi-defer.on{border-color:var(--gold);background:var(--gold-soft)}
.mi-next{border:1px solid var(--gold-500,#D9A866);background:var(--gold-500,#D9A866);color:var(--navy);transition:background-color .15s,transform .12s,box-shadow .15s}.mi-next:hover{background:var(--gold-600,#B8893F);border-color:var(--gold-600,#B8893F)}.mi-next:active{background:var(--gold-700,#B8893F);transform:translateY(1px);box-shadow:inset 0 2px 6px rgba(34,16,31,.22)}.mi-next:focus-visible{outline:none;box-shadow:0 0 0 3px #fff,0 0 0 6px var(--teal)}.mi-next:disabled{border-color:#EADFD6;background:#EADFD6;color:#B3A5AE;cursor:not-allowed}
.mi-nav{display:flex;flex-wrap:wrap;gap:6px;max-width:1100px;margin:6px auto 0;padding:0 18px}
.mi-num{min-width:40px;height:40px;border-radius:12px;border:1px solid #EADFD6;background:#fff;color:var(--navy);font-weight:900;cursor:pointer;padding:0 10px;font-size:13px}
.mi-num.ok{background:var(--teal-soft);border-color:var(--teal-line);color:var(--teal-deep)}.mi-num.def{border-color:var(--gold);background:var(--gold-soft)}.mi-num.now{outline:2px solid var(--navy);outline-offset:1px}
.mi-note.center{text-align:center}.mi-muted{color:var(--muted);font-size:14px}
.mi-toast{position:fixed;top:96px;left:50%;transform:translateX(-50%);z-index:50;display:flex;align-items:center;gap:8px;border-radius:16px;padding:12px 16px;font-weight:900;box-shadow:0 14px 30px rgba(42,22,38,.16);background:var(--navy);color:#fff;max-width:min(92vw,560px);text-align:center}
.mi-modal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(42,22,38,.6);padding:16px}.mi-modal .mi-card{width:min(520px,100%)}.mi-modal h3{margin:0 0 6px}
/* player */
.mi-player{color:#fff;border-radius:18px;background:var(--grad);padding:18px}
.mi-eq{display:flex;align-items:flex-end;justify-content:center;gap:6px;height:56px;margin-bottom:14px}.mi-eq span{width:6px;border-radius:999px;background:var(--gold);transition:opacity .3s}
.mi-pctl{display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap}
.mi-play{border:1px solid var(--gold);background:var(--gold);color:#2A1626;border-radius:999px;padding:12px 20px;font-weight:900;cursor:pointer}.mi-play:disabled{opacity:.4;cursor:not-allowed}
.mi-psoft{color:rgba(255,255,255,.8);font-size:12px;font-weight:800}
.mi-speed{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:10px;font-size:12px;color:rgba(255,255,255,.85)}.mi-speed button{border:1px solid rgba(255,255,255,.5);background:transparent;color:#fff;border-radius:999px;padding:4px 10px;font-weight:800;cursor:pointer;min-width:44px;min-height:28px}.mi-speed button.on{background:#fff;color:var(--navy)}.mi-speed button:disabled{opacity:.5;cursor:not-allowed}
.mi-levels-strip .floor{min-width:auto;padding:0 8px;background:var(--gold);color:#2A1626;border-color:var(--gold)}
.mi-pnote{margin:12px 0 0;border:1px solid rgba(217,168,102,.55);background:rgba(217,168,102,.16);border-radius:12px;padding:8px 12px;text-align:center;font-size:12px;font-weight:800}
/* review */
.mi-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:14px}
.mi-stat{background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px;text-align:center;box-shadow:0 8px 22px rgba(42,22,38,.05)}.mi-stat span{display:block;color:var(--muted);font-size:12px;font-weight:800}.mi-stat b{display:block;margin-top:4px;color:var(--navy);font-size:26px}
/* result */
.mi-wit-invalid{background:#FBEDE7!important;border-color:#F3C4B6!important;color:#9A3A2A!important}.mi-wit-clear{background:#E6F3F1!important;border-color:#BFE1DC!important;color:#1F4F4A!important}
.mi-exit-invite{margin:10px 0 14px;padding:12px 14px;border-radius:14px;background:#FBEDE7;border:1px solid #BFE1DC;color:#1F4F4A;font-size:14px;line-height:1.8}.mi-exit-invite p{margin:0}.mi-exit-k{font-weight:800;color:#D4614A;font-size:13px}.mi-exit-cells{font-weight:700}.mi-exit-rule{color:#5C4858;font-size:13px}.mi-exit-rule.mi-svc{margin-top:6px;padding:6px 10px;border-radius:8px;background:#FBF4EE;border:1px solid #F1D9A8;color:#3A1F36}
.mi-exit{margin:0 0 16px;padding:14px 16px;border-radius:16px;background:linear-gradient(135deg,#FBF4EE,#FBEDE7);border:1px solid #D9A866}.mi-exit-head{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:6px 0 10px}.mi-exit-badge{display:inline-block;padding:6px 12px;border-radius:999px;font-weight:800;font-size:14px;background:#EADFD6;color:#4A3645}.mi-exit-badge.passed{background:#E6F3F1;color:#2F6B66}.mi-exit-badge.conditional{background:#F1D9A8;color:#8A5A1E}.mi-exit-badge.failed{background:#FBEDE7;color:#9A3A2A}.mi-exit-total{font-size:15px;color:#3A1F36}
.mi-exit-skills{list-style:none;margin:0;padding:0;display:grid;gap:6px}.mi-exit-skills li{display:grid;grid-template-columns:minmax(110px,160px) 1fr 70px;gap:10px;align-items:center;font-size:13px}.mi-exit-skills li[data-state=below] .mi-exit-sp{color:#9A3A2A;font-weight:800}.mi-exit-bar{display:block;height:8px;border-radius:6px;background:#EADFD6;overflow:hidden;min-width:0}.mi-exit-bar i{display:block;height:100%;background:#D4614A;border-radius:6px}.mi-exit-skills li[data-state=below] .mi-exit-bar i{background:#D4614A}.mi-exit-sp{text-align:end;font-weight:700}
.mi-exit-growth{margin:10px 0 0;padding:8px 12px;border-radius:10px;background:#fff;border:1px dashed #D9A866;color:#3A1F36;font-weight:700;font-size:13px;line-height:1.7}.mi-exit-note{margin:8px 0 0;color:#5C4858;font-size:13px;line-height:1.7}.mi-exit .mi-btn{display:inline-flex;align-items:center;gap:6px;margin-top:10px;border:1.5px solid #D9A866;background:#D9A866;color:#3A1F36;border-radius:10px;padding:8px 16px;font-weight:900;font-size:14px;text-decoration:none}.mi-btn.ghost{background:#fff}.mi-btn.small{margin-top:0;padding:4px 10px;font-size:12.5px}
.mi-ledger{margin:0 0 12px;padding:10px 14px;border-radius:12px;font-weight:800;font-size:14px;line-height:1.7}.mi-ledger.iqra{background:#FBEDE7;border:1px solid #5EA8A0;color:#3A1F36}.mi-ledger.iqra a{color:inherit;text-decoration:none}.mi-ledger.iqra a:hover{text-decoration:underline}.mi-ledger.arch{background:#F6EBE0;color:#4A3645;border:1px solid #EADFD6}.mi-ledger.journey{background:#FBF4EE;color:#3A1F36;border:1px solid #E9C98A}.mi-ledger.journey a{color:#D4614A;font-weight:900}.mi-ledger.dec{background:#FBEDE7;color:#1F4F4A;border:1px solid #F6D3C8}.mi-ledger.wait{background:#FBF4EE;color:#8A5A1E;border:1px solid #F1D9A8}
.mi-rsplit{display:grid;gap:22px}
.mi-rlevel{display:grid;gap:4px;justify-items:start;border-radius:18px;background:var(--navy);color:#fff;padding:16px 18px}.mi-rlevel small{color:rgba(255,255,255,.75);font-size:12px;font-weight:800}.mi-rlevel b{font-size:46px;line-height:1.05}.mi-rlevel span{color:#E2CBDA;font-size:14px;line-height:1.6}
.mi-rgrid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:12px}
.mi-rstat{background:#FBF4EE;border-radius:16px;padding:12px}.mi-rstat span{display:block;color:var(--muted);font-size:12px;font-weight:800}.mi-rstat b{display:block;margin-top:4px;color:var(--navy);font-size:18px}.mi-rstat b small{color:var(--muted);font-size:12px}
.mi-conf.high{color:var(--teal-deep)}.mi-conf.medium{color:#8A5A1E}.mi-conf.border{color:#B9544A}
.mi-rec{margin-top:14px;border:1px solid var(--gold-line);background:var(--gold-soft);border-radius:16px;padding:14px}.mi-rec.teal{border-color:var(--teal-line);background:var(--teal-soft)}
.mi-rec span{color:var(--teal);font-size:12px;font-weight:900}.mi-rec p{margin:8px 0 0;line-height:1.8}.mi-rec ul{margin:8px 0 0;padding-inline-start:18px;line-height:1.9}
.mi-rskill{display:flex;align-items:center;gap:8px;margin-top:10px}.mi-rskill em{width:110px;font-style:normal;text-align:center;border:1px solid #EADFD6;border-radius:999px;padding:4px 6px;font-size:12px;font-weight:800;color:var(--navy)}
.mi-track{flex:1;height:8px;border-radius:999px;background:#EADFD6;overflow:hidden}.mi-track i{display:block;height:100%;background:var(--teal)}
.mi-rskill b{width:44px;font-size:12px}.mi-rskill small{border-radius:8px;background:var(--teal-soft);color:var(--teal-deep);padding:3px 6px;font-weight:900}
.mi-rlevels{display:flex;flex-wrap:wrap;gap:8px;direction:ltr}.mi-rlv{border:1px solid #EADFD6;background:#FBF4EE;border-radius:12px;padding:8px 10px;text-align:center;min-width:58px}
.mi-rlv.passed{border-color:var(--teal-line);background:var(--teal-soft)}.mi-rlv.failed{border-color:#F3C4B6;background:#FBEDE7}.mi-rlv.skipped{opacity:.6}.mi-rlv b,.mi-rlv span{display:block}.mi-rlv span{color:var(--muted);font-size:12px;font-weight:800}
.mi-steps{margin:0;padding-inline-start:18px;line-height:1.9}.mi-steps a{color:var(--teal);text-decoration:underline;text-underline-offset:3px}
.mi-code{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;margin-top:16px;border:1px solid var(--line);border-radius:16px;padding:14px;background:#FBF4EE}
.mi-code small{display:block;color:var(--muted);font-size:12px;font-weight:800}.mi-code b{display:block;font-size:22px;color:var(--navy);letter-spacing:.04em}.mi-code a{display:block;color:var(--teal);font-size:13px;text-decoration:underline;text-underline-offset:3px;word-break:break-all}
.mi-qr{background:#fff;border-radius:12px;padding:6px;border:1px solid var(--line)}.mi-qr svg{display:block}
.mi-rate{padding:0 7vw;max-width:980px;margin:0 auto}
.mi-foot{text-align:center;color:var(--muted);font-size:13px;padding:18px 7vw 28px}.mi-foot a{text-decoration:underline;text-underline-offset:3px}
@media(min-width:720px){.mi-two{grid-template-columns:1fr 1fr}.mi-stats{grid-template-columns:repeat(4,1fr)}.mi-rgrid{grid-template-columns:repeat(4,1fr)}}
@media(min-width:980px){.mi-hero{grid-template-columns:1.1fr .9fr}.mi-split{grid-template-columns:1fr 1fr}.mi-doors{grid-template-columns:1fr 1fr}.mi-rsplit{grid-template-columns:2fr 3fr}}
@media(max-width:860px){.mi-level{grid-template-columns:84px 1fr}.mi-specimen{grid-column:1 / -1}}
@media(max-width:720px){.mi-left .gd-trigger{display:none}.mi-langbtn{min-width:0}.mi-head{min-height:72px;padding:10px 16px;gap:10px}.mi-brand{font-size:30px}.mi-brand small{display:none}.mi-mark{font-size:22px}.mi-hero{padding:36px 16px 48px;min-height:0}.mi-inner,.mi-levels,.mi-band,.mi-finale{padding-left:16px;padding-right:16px}.mi-tbar{top:72px;padding:8px 16px}.mi-langbtn{min-width:0}.mi-level{grid-template-columns:1fr}.mi-lvcode{justify-items:start;grid-auto-flow:column;align-items:center;gap:10px}}
@media(prefers-reduced-motion:reduce){.mi-ring.gold{animation:none;opacity:1;transform:translate(-50%,-50%)}}
@media print{.mi-top,.mi-actions,.mi-nolink,.mi-foot{display:none !important}.mi,.mi-band{background:#fff !important;color:#2A1626 !important}.mi-band h1,.mi-band p,.mi-kicker{color:#2A1626 !important}.mi-wrap{margin-top:0}.mi-card{box-shadow:none;border:0}}
.mi-why{width:min(640px,100%);margin:0 auto}
.mi-why-lead{margin:0 0 14px;font-size:16.5px;line-height:1.9;color:var(--navy);font-weight:600}
.mi-why-field{position:relative;display:block}
.mi-why-field textarea{width:100%;box-sizing:border-box;border:1px solid #EADFD6;border-radius:14px;padding:14px 16px 28px;font:inherit;font-size:17px;line-height:1.7;resize:vertical;min-height:112px;background:#fff;color:var(--navy)}
.mi-why-field textarea:focus{outline:2px solid var(--teal);outline-offset:1px}
.mi-why-count{position:absolute;bottom:8px;inset-inline-end:14px;font-size:12px;color:#8E7F8A;font-variant-numeric:tabular-nums}
.mi-why-voice{margin-top:8px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.mi-why-review{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
${AUDIO_METER_CSS}
${COMPOSITE_CSS}
.mi-why-review audio{height:36px;max-width:260px}
.mi-why-actions{margin-top:16px}
.mi-why-foot{font-size:13px;margin-top:12px}
.mi-why-saved{margin:12px 0 0}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
`;
