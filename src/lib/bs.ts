// Nepal has no daylight saving, so Kathmandu is always UTC+5:45
export const KATHMANDU_OFFSET_MS = (5 * 60 + 45) * 60_000;
const MS_PER_DAY = 86_400_000;
const KEY_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const BS_MONTH_NAMES = [
  "Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin",
  "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
] as const;

// Month lengths come from the published calendar; no formula exists
const MONTH_LENGTHS: Record<number, readonly number[]> = {
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  // Provisional until the official 2084 calendar is published
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
};
const FIRST_YEAR = 2083;
// 1 Baisakh 2083 is 2026-04-14, counted in days since 1970-01-01
const FIRST_DAY = Date.UTC(2026, 3, 14) / MS_PER_DAY;

export type BsDate = { year: number; month: number; day: number };

function sumOf(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function lengthsOf(year: number): readonly number[] {
  const lengths = MONTH_LENGTHS[year];
  if (!lengths) throw new RangeError(`BS year ${year} is not in the calendar table`);
  return lengths;
}

export function daysInBsMonth(year: number, month: number): number {
  return lengthsOf(year)[month - 1];
}

function bsToDayNumber({ year, month, day }: BsDate): number {
  if (month < 1 || month > 12 || day < 1 || day > daysInBsMonth(year, month)) {
    throw new RangeError(`Invalid BS date ${year}-${month}-${day}`);
  }
  let days = FIRST_DAY;
  for (let earlier = FIRST_YEAR; earlier < year; earlier++) days += sumOf(lengthsOf(earlier));
  return days + sumOf(lengthsOf(year).slice(0, month - 1)) + day - 1;
}

function dayNumberToBs(dayNumber: number): BsDate {
  let rest = dayNumber - FIRST_DAY;
  if (rest < 0) throw new RangeError("Date is before the BS calendar table");
  for (let year = FIRST_YEAR; ; year++) {
    const lengths = lengthsOf(year);
    for (let index = 0; index < 12; index++) {
      if (rest < lengths[index]) return { year, month: index + 1, day: rest + 1 };
      rest -= lengths[index];
    }
  }
}

function kathmanduDayNumber(instant: Date): number {
  return Math.floor((instant.getTime() + KATHMANDU_OFFSET_MS) / MS_PER_DAY);
}

export function adToBs(day: string): BsDate {
  const [year, month, date] = day.split("-").map(Number);
  return dayNumberToBs(Date.UTC(year, month - 1, date) / MS_PER_DAY);
}

export function bsToAd(date: BsDate): string {
  return new Date(bsToDayNumber(date) * MS_PER_DAY).toISOString().slice(0, 10);
}

export function bsDateOf(instant: Date): BsDate {
  return dayNumberToBs(kathmanduDayNumber(instant));
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function parseKey(key: string): { year: number; month: number } {
  const [year, month] = key.split("-").map(Number);
  return { year, month };
}

export function bsMonthOf(instant: Date): string {
  const { year, month } = bsDateOf(instant);
  return monthKey(year, month);
}

// Kathmandu midnight on day 1, which is 18:15 UTC the day before
export function bsMonthBounds(key: string): { start: Date; end: Date } {
  const { year, month } = parseKey(key);
  const start = bsToDayNumber({ year, month, day: 1 }) * MS_PER_DAY - KATHMANDU_OFFSET_MS;
  return { start: new Date(start), end: new Date(start + daysInBsMonth(year, month) * MS_PER_DAY) };
}

// Steps the key, never a date, so day 32 can never clamp
export function shiftBsMonth(key: string, delta: number): string {
  const { year, month } = parseKey(key);
  const index = year * 12 + month - 1 + delta;
  return monthKey(Math.floor(index / 12), (index % 12) + 1);
}

// URLs are user input; only months the table knows are valid
export function isBsMonthKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = KEY_PATTERN.exec(value);
  return match !== null && Number(match[1]) in MONTH_LENGTHS;
}

// Rows written before the BS switch hold AD keys; never rename them wrongly
export function bsMonthName(key: string): string {
  if (!isBsMonthKey(key)) return key;
  const { year, month } = parseKey(key);
  return `${BS_MONTH_NAMES[month - 1]} ${year}`;
}

export function formatBsDay(instant: Date, now: Date): string {
  const { year, month, day } = bsDateOf(instant);
  const label = `${day} ${BS_MONTH_NAMES[month - 1]}`;
  return year === bsDateOf(now).year ? label : `${label} ${year}`;
}

export function bsTableEnd(): Date {
  const lastYear = Math.max(...Object.keys(MONTH_LENGTHS).map(Number));
  return bsMonthBounds(monthKey(lastYear, 12)).end;
}
