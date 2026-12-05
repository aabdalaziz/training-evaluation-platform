// P86-ب (تكملة): بطاقة مشاركة بالاقتباس لمقال منشور — SVG خالص (بلا مكتبات).
// الاقتباس أول جملة من المقال، ويُقتطع إن طال. الرابط يعود إلى المقال.

export const CARD = { w: 1200, h: 630 } as const;
const PAPER = '#FBF4EE', PLUM = '#3A1F36', CORAL = '#D4614A', INK = '#2A1626', MUTED = '#8A7A84';

export function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** أول جملة من أول فقرة، مقطوعة عند الحد مع نقاط. */
export function quoteFrom(body: string, max = 150): string {
  const first = String(body || '').split(/\n{2,}/)[0].trim().replace(/\s+/g, ' ');
  const sentence = first.split(/(?<=[.!?؟۔])\s/)[0] || first;
  if (sentence.length <= max) return sentence;
  return sentence.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

/** تقسيم نص إلى أسطر بعدد أحرف تقريبي، دون كسر الكلمات. */
export function wrap(text: string, perLine: number, maxLines: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (next.length > perLine && cur) { lines.push(cur); cur = w; } else cur = next;
    if (lines.length === maxLines) break;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…';
  }
  return lines;
}

export function buildCardSvg(input: { title: string; quote: string; url: string; lang: 'ar' | 'en' | 'fr' }): string {
  const rtl = input.lang === 'ar';
  const anchor = rtl ? 'end' : 'start';
  const x = rtl ? CARD.w - 90 : 90;
  const dir = rtl ? 'rtl' : 'ltr';
  const titleLines = wrap(input.title, 38, 2);
  const quoteLines = wrap(input.quote, 58, 4);
  const titleSvg = titleLines.map((l, i) => `<text x="${x}" y="${170 + i * 58}" text-anchor="${anchor}" direction="${dir}" font-size="44" font-weight="800" fill="${PLUM}">${xmlEscape(l)}</text>`).join('');
  const quoteY = 170 + titleLines.length * 58 + 70;
  const quoteSvg = quoteLines.map((l, i) => `<text x="${x}" y="${quoteY + i * 48}" text-anchor="${anchor}" direction="${dir}" font-size="32" fill="${INK}">${xmlEscape(l)}</text>`).join('');
  const footerY = CARD.h - 70;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD.w}" height="${CARD.h}" viewBox="0 0 ${CARD.w} ${CARD.h}">
  <rect width="${CARD.w}" height="${CARD.h}" fill="${PAPER}"/>
  <rect x="0" y="0" width="${CARD.w}" height="12" fill="${CORAL}"/>
  <text x="${x}" y="110" text-anchor="${anchor}" direction="${dir}" font-size="24" font-weight="800" fill="${CORAL}">${rtl ? 'المساحة الحرة · أَثَر' : 'Free space · Athar'}</text>
  ${titleSvg}
  ${quoteSvg}
  <line x1="90" y1="${footerY - 36}" x2="${CARD.w - 90}" y2="${footerY - 36}" stroke="#E3D2C2" stroke-width="2"/>
  <text x="${x}" y="${footerY}" text-anchor="${anchor}" direction="ltr" font-size="24" fill="${MUTED}">${xmlEscape(input.url)}</text>
</svg>`;
}
