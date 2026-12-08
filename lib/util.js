'use strict';

// Small shared helpers: Asia/Dhaka dates, Bengali numerals, HTML escaping.

const DHAKA_TZ = 'Asia/Dhaka';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

function toBn(value) {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

// Returns { ymd: 'YYYY-MM-DD', weekday: 0-6 (0 = Sunday), year, month, day }
function dhakaToday(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const wdShort = get('weekday');
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    ymd: `${year}-${month}-${day}`,
    year,
    month,
    day,
    weekday: weekdayMap[wdShort],
  };
}

const WEEKDAY_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const MONTH_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];

// Classes run Sunday to Thursday; Friday and Saturday are holidays.
function isClassDay(weekday) {
  return weekday >= 0 && weekday <= 4;
}

function prettyDateBn(ymd) {
  if (!ymd) return '';
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${toBn(d)} ${MONTH_BN[m - 1]} ${toBn(y)}`;
}

// Dhaka calendar date (YYYY-MM-DD) of any timestamp value.
// TIMESTAMPTZ values arrive as UTC ISO text, so slicing the first 10 chars
// can show the previous day for evening actions; always convert via Dhaka.
function dhakaYmdOf(value) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return dhakaToday(d).ymd;
}

function monthKeyOf(ymd) {
  return String(ymd).slice(0, 7); // YYYY-MM
}

function currentMonthKey() {
  return dhakaToday().ymd.slice(0, 7);
}

function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Extract a YouTube video id from a full URL, a short URL, or a bare id.
function youtubeId(input) {
  if (!input) return '';
  const s = String(input).trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

module.exports = {
  toBn,
  dhakaToday,
  dhakaYmdOf,
  WEEKDAY_BN,
  MONTH_BN,
  isClassDay,
  prettyDateBn,
  monthKeyOf,
  currentMonthKey,
  esc,
  youtubeId,
};
