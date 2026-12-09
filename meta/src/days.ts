// The two clocks (docs/economy.md section 7). Pure calendar arithmetic on
// epoch milliseconds and 'YYYY-MM-DD' strings: no Date object, no clock read.
// The shell passes `now` (Date.now()) and the offset of local time from UTC.
import type { Days } from './types';

const MS_DAY = 86_400_000;
const MS_MIN = 60_000;

/** Days since 1970-01-01 of a proleptic Gregorian date (H. Hinnant's days_from_civil). */
function fromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Inverse of fromCivil. */
function toCivil(n: number): { y: number; m: number; d: number } {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

const pad = (n: number, w: number): string => String(n).padStart(w, '0');

/** 'YYYY-MM-DD' of a day number (days since 1970-01-01). */
export function dayString(n: number): string {
  const { y, m, d } = toCivil(n);
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

/** Day number of 'YYYY-MM-DD', or NaN if the text is not a valid date. */
export function dayNumber(day: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return NaN;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return NaN;
  const n = fromCivil(y, mo, d);
  return dayString(n) === day ? n : NaN;
}

/**
 * The local calendar day of `now` (epoch ms). `tzOffsetMinutes` is local time
 * minus UTC in minutes: +60 in Berlin in winter, -300 in New York. In the
 * browser that is `-new Date().getTimezoneOffset()` (note the sign).
 */
export function localDay(now: number, tzOffsetMinutes: number): string {
  return dayString(Math.floor((now + tzOffsetMinutes * MS_MIN) / MS_DAY));
}

/** The UTC calendar day of `now`: the Daily Challenge course and its board. */
export function utcDay(now: number): string {
  return localDay(now, 0);
}

/** Both day strings of `now`. */
export function daysOf(now: number, tzOffsetMinutes: number): Days {
  return { local: localDay(now, tzOffsetMinutes), utc: utcDay(now) };
}

/** `day` moved by `n` days. */
export function addDays(day: string, n: number): string {
  return dayString(dayNumber(day) + n);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  return dayNumber(b) - dayNumber(a);
}

/** 0 = Monday ... 6 = Sunday. */
export function weekday(day: string): number {
  return (((dayNumber(day) + 3) % 7) + 7) % 7;
}

/** ISO 8601 week of a day, 'YYYY-Www' (weeks start on Monday). */
export function isoWeek(day: string): string {
  const n = dayNumber(day);
  const thursday = n - weekday(day) + 3;
  const y = toCivil(thursday).y;
  const week = Math.floor((thursday - fromCivil(y, 1, 1)) / 7) + 1;
  return `${pad(y, 4)}-W${pad(week, 2)}`;
}

/** Milliseconds from `now` to the next UTC midnight (when the next Daily course arrives). */
export function msToNextUtcDay(now: number): number {
  return MS_DAY - (((now % MS_DAY) + MS_DAY) % MS_DAY);
}

/** 'YYYY-MM' of a day. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** Months from `a` to `b` ('YYYY-MM'), positive when b is later. */
export function monthsBetween(a: string, b: string): number {
  const ya = Number(a.slice(0, 4)), ma = Number(a.slice(5, 7));
  const yb = Number(b.slice(0, 4)), mb = Number(b.slice(5, 7));
  return (yb - ya) * 12 + (mb - ma);
}

/** 'YYYY-MM' moved by `n` months. */
export function addMonths(month: string, n: number): string {
  const t = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${pad(Math.floor(t / 12), 4)}-${pad((t % 12) + 1, 2)}`;
}
