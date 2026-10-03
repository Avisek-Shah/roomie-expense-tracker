import { monthOf } from "./collections";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTH_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])$/;

// Nepal has no daylight saving, so Kathmandu is always UTC+5:45
export const KATHMANDU_OFFSET_MS = (5 * 60 + 45) * 60_000;

function toParts(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return { year, monthIndex: monthNumber - 1 };
}

function fromUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(month: string, delta: number): string {
  const { year, monthIndex } = toParts(month);
  return fromUtcDate(new Date(Date.UTC(year, monthIndex + delta, 1)));
}

export function monthRange(month: string): { start: Date; end: Date } {
  const { year, monthIndex } = toParts(month);
  return {
    start: new Date(Date.UTC(year, monthIndex, 1) - KATHMANDU_OFFSET_MS),
    end: new Date(Date.UTC(year, monthIndex + 1, 1) - KATHMANDU_OFFSET_MS),
  };
}

export function isCurrentMonth(month: string, now: Date): boolean {
  return month === monthOf(now);
}

// Future months have nothing to show, so they fall back like bad input
export function resolveMonth(param: string | string[] | undefined, now: Date): string {
  const current = monthOf(now);
  if (typeof param !== "string" || !MONTH_PATTERN.test(param) || param > current) return current;
  return param;
}

// Nothing exists before the first collection, so previous stops there
export function monthNav(
  month: string,
  now: Date,
  floor: string | null,
): { previous: string | null; next: string | null } {
  return {
    previous: floor !== null && month > floor ? shiftMonth(month, -1) : null,
    next: isCurrentMonth(month, now) ? null : shiftMonth(month, 1),
  };
}

export function monthName(month: string): string {
  const { year, monthIndex } = toParts(month);
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}
