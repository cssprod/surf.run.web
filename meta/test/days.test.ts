import { describe, expect, it } from 'vitest';
import { addDays, addMonths, dayNumber, dayString, daysBetween, isoWeek, localDay, monthsBetween, msToNextUtcDay, utcDay, weekday } from '../src/days';

const H = 3_600_000;
// 2026-12-09T23:30:00Z
const T = dayNumber('2026-12-09') * 24 * H + 23.5 * H;

describe('local and UTC days', () => {
  it('round-trips day numbers', () => {
    expect(dayNumber('1970-01-01')).toBe(0);
    expect(dayString(0)).toBe('1970-01-01');
    for (const d of ['2000-02-29', '2024-12-31', '2026-12-09', '2100-03-01', '1969-12-31']) expect(dayString(dayNumber(d))).toBe(d);
    expect(dayNumber('2026-02-30')).toBeNaN();
    expect(dayNumber('garbage')).toBeNaN();
  });

  it('localDay follows the offset (local minus UTC, minutes)', () => {
    expect(utcDay(T)).toBe('2026-12-09');
    expect(localDay(T, 0)).toBe('2026-12-09');
    expect(localDay(T, 60)).toBe('2026-12-10'); // Berlin: 00:30 next day
    expect(localDay(T, -300)).toBe('2026-12-09'); // New York: 18:30
    expect(localDay(T - 24 * H, -600)).toBe('2026-12-08');
    expect(localDay(dayNumber('2026-12-10') * 24 * H - 1, 0)).toBe('2026-12-09');
    expect(localDay(dayNumber('2026-12-10') * 24 * H, 0)).toBe('2026-12-10');
  });

  it('weekday, ISO week and arithmetic', () => {
    expect(weekday('2026-12-07')).toBe(0); // Monday
    expect(weekday('2026-12-13')).toBe(6);
    expect(isoWeek('2026-12-09')).toBe('2026-W50');
    expect(isoWeek('2021-01-03')).toBe('2020-W53');
    expect(isoWeek('2024-12-30')).toBe('2025-W01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-01', '2026-12-09')).toBe(8);
    expect(msToNextUtcDay(T)).toBe(0.5 * H);
    expect(monthsBetween('2026-11', '2027-02')).toBe(3);
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
  });
});
