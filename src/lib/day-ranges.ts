import { KATHMANDU_OFFSET_MS, shiftMonth } from "./months";
import { formatDayMonth } from "./swaps";

export type DayRange = { from: string; to: string };
export type RangePreset = DayRange & { label: string };

const DAY_PATTERN = /^20\d{2}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

function utcMidnight(day: string): number {
  const [year, month, date] = day.split("-").map(Number);
  return Date.UTC(year, month - 1, date);
}

function dayOf(utcMs: number): string {
  return new Date(utcMs).toISOString().slice(0, 10);
}

export function shiftDay(day: string, delta: number): string {
  return dayOf(utcMidnight(day) + delta * MS_PER_DAY);
}

// Rejects days like 2026-02-30 that Date would roll into March
function isDay(value: unknown): value is string {
  return typeof value === "string" && DAY_PATTERN.test(value) && dayOf(utcMidnight(value)) === value;
}

function monthStart(month: string): string {
  return `${month}-01`;
}

function monthEnd(month: string): string {
  return shiftDay(monthStart(shiftMonth(month, 1)), -1);
}

export function resolveDayRange(
  from: string | string[] | undefined,
  to: string | string[] | undefined,
  today: string,
): DayRange {
  if (!isDay(from) || !isDay(to)) return { from: monthStart(today.slice(0, 7)), to: today };
  // No future days have data, so they clamp to today like bad input
  const [first, last] = [from, to].map((day) => (day > today ? today : day)).sort();
  return { from: first, to: last };
}

export function dayRangeBounds({ from, to }: DayRange): { start: Date; end: Date } {
  return {
    start: new Date(utcMidnight(from) - KATHMANDU_OFFSET_MS),
    end: new Date(utcMidnight(to) + MS_PER_DAY - KATHMANDU_OFFSET_MS),
  };
}

export function rangePresets(today: string): RangePreset[] {
  const month = today.slice(0, 7);
  const lastMonth = shiftMonth(month, -1);
  return [
    { label: "Last 7 days", from: shiftDay(today, -6), to: today },
    { label: "This month", from: monthStart(month), to: today },
    { label: "Last month", from: monthStart(lastMonth), to: monthEnd(lastMonth) },
    { label: "Last 3 months", from: monthStart(shiftMonth(month, -2)), to: today },
  ];
}

export function formatDayRange({ from, to }: DayRange): string {
  const [fromYear, toYear] = [from.slice(0, 4), to.slice(0, 4)];
  if (from === to) return `${formatDayMonth(from)} ${fromYear}`;
  const start = fromYear === toYear ? formatDayMonth(from) : `${formatDayMonth(from)} ${fromYear}`;
  return `${start} – ${formatDayMonth(to)} ${toYear}`;
}
