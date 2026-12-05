/**
 * Test entry point — imports every *.test.ts file so `npm test` works on
 * Node 20+ (which does not auto-discover .ts files) and on all platforms.
 */
import './remoteLearningSurvey.test';
import './reportsCenter.test';
import './certificates.test';
import './impact.test';
import './impact-import.test';
import './attendance.test';
import './behavior.test';
import './notifications.test';
import './me.test';
import './outcomes.test';
import './program-report.test';
import './cohorts.test';
import './audit.test';
import './health.test';
import './access.test';
import './templates.test';
import './readiness.test';
import './backup.test';
import './portal.test';
import './catalog.test';
import './payments.test';
import './webhook.test';
import './consulting.test';
import './resources.test';
import './live.test';
import './placement.test';
import './profile.test';
import './org.test';
import './sector-impact.test';
import './ai-athar.test';
import './sim.test';
import './twin.test';
import './missions.test';
import './contracts.test';
import './p13.test';
import './p13b.test';
import './p13c.test';
import './p14.test';
import './p15.test';
import './p16.test';
import './p17.test';
import './p18.test';

import './p19.test';
import './p20.test';
import './p21.test';
import './p22.test';
import './p23.test';
import './p24.test';
import './p25.test';
import './p26.test';
import './p27.test';
import './p28.test';
import './p29.test';
import './p30.test';
import './p31.test';
import './p31b.test';
import './p32.test';
import './p33.test';
import './p34.test';
import './p35.test';
import './p36.test';
import './p37.test';
import './p38.test';
import './p39.test';
import './miaar.test';
import './miaar-m2b.test';
import './ui-keys.test';
import './search.test';
import './roles.test';
import './hub.test';
import './rooms.test';
import './miaar-m3.test';
import './miaar-m4.test';
import './miaar-speed.test';
import './way.test';
import './voice.test';
import './miaar-m4b.test';
import './miaar-m5a.test';
import './p44.test';
import './p45.test';
import './p46.test';
import './p46r2.test';
import './p46r3.test';
import './p46r3b.test';
import './p46r4.test';
import './p46r4b.test';
import './p47.test';
import './p47b.test';
import './p48.test';
import './p48b.test';
import './p49.test';
import './p49c.test';
import './p49e-pulse.test';
import './miaar-m6.test';
import './miaar-m7.test';
import './miaar-m8.test';
import './miaar-m8b.test';
import './miaar-m8c.test';
import './miaar-m6b.test';
import './miaar-m6c.test';
import './miaar-m9.test';
import './p39-notices.test';
import './miaar-m10.test';
import './iqra-q1.test'; /* اقْرَأْ ق1 */
import './iqra-step2.test'; /* اقْرَأْ الخطوة 2: 100 ساعة + جولة الملاحظات */
import './iqra-q2.test'; /* اقْرَأْ ق٢: العَتَبة عبر عُبور · طابور أُنتج */
import './athar-font.test'; /* خطّ أَثَر */
import './miaar-m11.test';
import './miaar-m12.test';
import './p50-sign.test'; /* P50 «توقيعي» */
import './p51-day.test'; /* P51 «دفتر اليوم» */
import './p52-letter.test'; /* P52 «رسالة الشهر» */
import './p53-word-reply.test'; /* P53 «ردّ على الكلمة» */
import './p54-voice-reply.test'; /* P54 «أمانة صوتية» */
import './p55-voice-word.test'; /* P55 «كلمة صوتية» */
import './p56-week-echo.test';
import './p57-pulse.test'; /* P56 «صدى الأسبوع» */
import './p53b-mail-draft.test'; // P53-ب «أرسل من بريدك»
import './p58-map.test'; /* P58 «خريطة أثرك» */
import './p59-weave.test';
import './p60-map-voice.test';
import './p61-program-weave.test'; /* P61 «نسيج البرنامج» */
import './p62-self-letter.test'; /* P62 «رسالة إلى نفسي بعد سنة» */
import './p63-grad-day.test'; /* P63 «يوم تخرّجي — بكلماتي» */
import './p64-first-day.test'; /* P64 «أول يوم — قال من سبقك» */
import './p66-room-calendar.test'; /* P66 «أيام التدريب وفترات التطبيق» */
import './p66b-diploma.test'; /* P66-ب «هيكل الدبلوم» */
import './p65-shield.test'; /* P65 «درع أَثَر — الطبقة الثانية» */
import './p67-org-policy.test'; /* P67 «سياسة الجهة — الاسم يدخل من الباب» */
import './p68-leadership-report.test'; /* P68 «تقرير القيادة» — صفحة واحدة موقَّعة ATH-LR تنتهي بقرار */
import './p68b-frozen-form.test'; /* P68-ب «النموذج المثبَّت» — ورقة واحدة موقَّعة ATH-FM لكل دعوة · القفل عند أول جلسة */
import './p68b2-twin-stamp.test'; /* P68-ب-2 «توأم النموذج» (ورقتان أ/ب بالبريد) و«ختم المراقب» (QR موقَّع · عدّ القاعة) */
import './p69-demo.test'; /* P69 «غرفة العرض» — المستأجر التجريبي «قيادة افتراضية — المنطقة س»: بناء بخطوات · محو من البيان فقط */
import './p70-level-page.test'; /* P70 «بكلماتي عبر المستوى» — صفحة المستوى بكلمات المشارك: النافذة من تقويم الشعبة · البطاقات من كلماته · «عبرتُ» بالكلمات · ختم ATH-LV · الكلمة التي تعبر */
import './p70b-echo.test'; /* P70-ب «رجع الصدى» — صدى المستوى للأستاذ (k ≥ 5 · بلا أسماء · بلا مِعيار) · كلمة العبور · صدى الصدى · شاهد الاعتماد 3.5 */
import './p71-entry-line.test'; /* P71 «يوم دخلتُ» — سطر الدخول بكلمات المتعلّم يوم التسكين */
import './p72-sound.test'; /* P72 «ضبط الصوت» في جهاز المتعلّم + «أول محاضرة» في الممرّ */
import './p73-hour.test'; /* P73 «ساعة أَثَر» — لقاء التأمل الأسبوعي للشعبة */
import './p74-heard.test'; /* P74 «سمعناكم» + «بصوتِ واحدٍ منّا» */
import './p75-why.test'; /* P75 «لماذا جاؤوا» */
import './domain.test'; /* النطاق الرسمي athar-portal.com (2026-11-15): الافتراضيات · المُرسِل · robots/sitemap */
import './iqra-pre-t3.test'; /* اقْرَأْ تمهيديّ ت٣: سقف 40 + تحديث المعتمدة */
import './miaar-invite-mail.test';
import './miaar-cleanup.test';
import './gate.test'; /* P79 */
import './p80-shield.test'; /* P80 */
import './p82-reader.test'; /* P82 */
import './p84-live.test'; /* P84 */
import './p83-finance.test'; /* P83 */
import './p85-insight.test'; /* P85 */
import './p85-docx.test'; /* P85 */
import './p85-charts.test'; /* P85 */
import './p81-clock.test'; /* P81 */
import './p88-france.test'; /* P88 */
import './p89-eval-fr.test'; /* P89 */
import './p91-cert-fr.test'; /* P91 */
import './p92-attend-fr.test'; /* P92 */
import './p95-verify-i18n.test'; /* P95 */
import './p100-preflight.test'; /* P100-A5 */

import './voices.test';
import './p86a.test'; /* P86-أ */
import './p86b.test'; /* P86-ب */
import './p86c.test'; /* P86-ب تكملة: صوت وبطاقة */
