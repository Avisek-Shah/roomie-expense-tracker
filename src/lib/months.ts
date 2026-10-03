import { bsMonthOf, isBsMonthKey, shiftBsMonth } from "./bs";

export { bsMonthName as monthName } from "./bs";

export function isCurrentMonth(month: string, now: Date): boolean {
  return month === bsMonthOf(now);
}

// Future months have nothing to show, so they fall back like bad input
export function resolveMonth(param: string | string[] | undefined, now: Date): string {
  const current = bsMonthOf(now);
  if (!isBsMonthKey(param) || param > current) return current;
  return param;
}

// Nothing exists before the first record, so previous stops there
export function monthNav(
  month: string,
  now: Date,
  floor: string | null,
): { previous: string | null; next: string | null } {
  return {
    previous: floor !== null && month > floor ? shiftBsMonth(month, -1) : null,
    next: isCurrentMonth(month, now) ? null : shiftBsMonth(month, 1),
  };
}

export function earliestMonth(instants: Date[], monthKeys: string[]): string | null {
  return [...instants.map(bsMonthOf), ...monthKeys].sort()[0] ?? null;
}
