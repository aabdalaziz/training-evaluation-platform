// اختبارات P86-ب (تكملة): القراءة الصوتية (صوت المتصفح) وبطاقة المشاركة
import test from 'node:test';
import assert from 'node:assert/strict';
import { approveAudioTransition, audioPublic, AUDIO_LANGS, SPEECH_LOCALE } from '../lib/free/audio';
import { quoteFrom, wrap, buildCardSvg, xmlEscape } from '../lib/free/card';

const AUTHOR = 'author-1', TRANSLATOR = 'translator-2', REVIEWER = 'reviewer-3';
const pub = { status: 'published', author_id: AUTHOR, translator_id: TRANSLATOR };

test('اللغات ورموز النطق: العربية والإنجليزية والفرنسية فقط', () => {
  assert.deepEqual([...AUDIO_LANGS], ['ar', 'en', 'fr']);
  assert.equal(SPEECH_LOCALE.ar, 'ar-SA');
  assert.equal(SPEECH_LOCALE.en, 'en-US');
  assert.equal(SPEECH_LOCALE.fr, 'fr-FR');
});

test('الاعتماد: الطاقم الكاتب فقط، على مقال منشور', () => {
  assert.equal(approveAudioTransition(pub, 'none', 'ar', 'ar', REVIEWER, true).ok, true);
  assert.equal((approveAudioTransition(pub, 'none', 'ar', 'ar', REVIEWER, false) as any).error, 'forbidden');
  assert.equal((approveAudioTransition({ ...pub, status: 'review' }, 'none', 'ar', 'ar', REVIEWER, true) as any).error, 'not_published');
});

test('الاعتماد: الكاتب لا يعتمد قراءته، والمترجم لا يعتمد قراءة ترجمته', () => {
  assert.equal((approveAudioTransition(pub, 'none', 'ar', 'ar', AUTHOR, true) as any).error, 'author_self_approval');
  assert.equal((approveAudioTransition(pub, 'none', 'en', 'approved', AUTHOR, true) as any).error, 'author_self_approval');
  assert.equal((approveAudioTransition(pub, 'none', 'en', 'approved', TRANSLATOR, true) as any).error, 'translator_self_approval');
  assert.equal((approveAudioTransition(pub, 'none', 'fr', 'approved', TRANSLATOR, true) as any).error, 'translator_self_approval');
  assert.equal(approveAudioTransition(pub, 'none', 'ar', 'ar', TRANSLATOR, true).ok, true, 'المترجم يعتمد العربية');
});

test('الاعتماد: الإنجليزية والفرنسية تتطلب ترجمة معتمدة أولاً', () => {
  assert.equal((approveAudioTransition(pub, 'none', 'en', 'draft', REVIEWER, true) as any).error, 'text_not_approved');
  assert.equal(approveAudioTransition(pub, 'none', 'en', 'approved', REVIEWER, true).ok, true);
});

test('الاعتماد: لا يُعتمد مرتين', () => {
  assert.equal((approveAudioTransition(pub, 'approved', 'ar', 'ar', REVIEWER, true) as any).error, 'already_approved');
});

test('العرض العام: منشور + معتمد + ترجمة معتمدة لغير العربية', () => {
  assert.equal(audioPublic({ status: 'published' }, 'approved', 'ar', 'ar'), true);
  assert.equal(audioPublic({ status: 'published' }, 'approved', 'en', 'draft'), false, 'ترجمة غير معتمدة');
  assert.equal(audioPublic({ status: 'published' }, 'approved', 'en', 'approved'), true);
  assert.equal(audioPublic({ status: 'review' }, 'approved', 'ar', 'ar'), false, 'غير منشور');
  assert.equal(audioPublic({ status: 'published' }, 'none', 'ar', 'ar'), false, 'غير معتمد');
});

test('بطاقة المشاركة: الاقتباس أول جملة ويُقتطع عند الحد', () => {
  assert.equal(quoteFrom('الجملة الأولى. الثانية هنا.\n\nفقرة أخرى'), 'الجملة الأولى.');
  const q = quoteFrom('كلمة '.repeat(60), 40);
  assert.ok(q.length <= 40 && q.endsWith('…'));
});

test('بطاقة المشاركة: تقسيم الأسطر لا يتجاوز الحد', () => {
  const lines = wrap('a '.repeat(200).trim(), 20, 3);
  assert.equal(lines.length, 3);
  assert.ok(lines.every((l) => l.length <= 25));
});

test('بطاقة المشاركة: SVG صالح، ويُهرّب الرموز الخاصة', () => {
  const svg = buildCardSvg({ title: 'عنوان <script>&"', quote: 'اقتباس', url: 'https://athar-portal.com/free/x', lang: 'ar' });
  assert.ok(svg.startsWith('<svg'));
  assert.equal(svg.includes('<script>'), false);
  assert.ok(svg.includes('&lt;script&gt;'));
  assert.ok(svg.includes('direction="rtl"'));
  assert.ok(buildCardSvg({ title: 'T', quote: 'Q', url: 'u', lang: 'en' }).includes('direction="ltr"'));
  assert.equal(xmlEscape('a&b'), 'a&amp;b');
});
