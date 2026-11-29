/* بَيان (هـ-6-ج) — سجلّ الجلسات التجريبية بترتيب المنهج: البيت (ا) ثم السوق (ب) ثم المدرسة (ت) ثم المدرسة 2 (ت ب) ثم الحديقة (ث) ثم المسجد (ج) والمسجد ب … حتى بيت الجدّة (ر) */
import type { SessionData } from './types';
import { BAYT } from './bayt';
import { SOUQ } from './souq';
import { MADRASA } from './madrasa';
import { MADRASA2 } from './madrasa2';
import { HADIQA } from './hadiqa';
import { HADIQA2 } from './hadiqa2';
import { MASJID } from './masjid';
import { MASJID2 } from './masjid2';
import { MAZRAA } from './mazraa';
import { MAZRAA2 } from './mazraa2';
import { SHUKR } from './shukr';
import { BAHR } from './bahr';
import { BAHR2 } from './bahr2';
import { JADDA_S } from './jadda';

export const SESSIONS: SessionData[] = [BAYT, SOUQ, MADRASA, MADRASA2, HADIQA, HADIQA2, MASJID, MASJID2, MAZRAA, MAZRAA2, SHUKR, BAHR, BAHR2, JADDA_S].sort((a, b) => a.meta.order - b.meta.order);
export const DEFAULT_SESSION = SESSIONS[0];
export const getSession = (slug: string | undefined): SessionData | undefined => SESSIONS.find(s => s.slug === slug);
export const STATIONS = [
  { key: 'start',  title: 'هَيّا نَبْدَأ',          icon: '☀️' },
  { key: 'story',  title: 'الحِكاية',               icon: '📖' },
  { key: 'harf',   title: 'حَرْف يَرْسُم',           icon: '✏️' },
  { key: 'nasheed', title: 'نَشيدُ الْجَلْسَة',       icon: '🎶' },
  { key: 'play',   title: 'هَيّا بِنا نَلْعَب',      icon: '🎲' },
  { key: 'act',    title: 'هَيّا بِنا نُمَثِّل',      icon: '🎭' },
  { key: 'hadith', title: 'في مَدْرَسَةِ المُصْطَفى ﷺ', icon: '🕌' },
  { key: 'quran',  title: 'هَيّا بِنا نَتْلو',       icon: '📿' },
  { key: 'athari', title: 'أَثَري اليَوْم',          icon: '🌱' },
] as const;
export type StationKey = typeof STATIONS[number]['key'];
