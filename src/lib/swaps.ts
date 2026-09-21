import { kathmanduDay } from "./collections";
import { MAX_LABEL_LENGTH } from "./parseCommand";

const MS_PER_DAY = 86_400_000;

// A fixed table, so the output never depends on the server's locale data.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type SwapProblemReason = "missing" | "too_many" | "no_letter" | "label_too_long";

export type SwapArgsResult = { ok: true; item: string } | { ok: false; reason: SwapProblemReason };

function utcMidnight(day: string): number {
  const [year, month, date] = day.split("-").map(Number);
  return Date.UTC(year, month - 1, date);
}

// Compares calendar days, so 23:30 to 00:30 counts as one day.
export function daysBetween(fromDay: string, toDay: string): number {
  return (utcMidnight(toDay) - utcMidnight(fromDay)) / MS_PER_DAY;
}

export function lastedDays(swapDates: Date[]): number[] {
  const days = swapDates.map(kathmanduDay);
  return days.slice(1).map((day, index) => daysBetween(days[index], day));
}

export function formatDayMonth(day: string): string {
  const [, month, date] = day.split("-");
  return `${Number(date)} ${MONTHS[Number(month) - 1]}`;
}

// Reads structure only: one word with a letter. There is no list of items.
export function parseSwapArgs(args: string): SwapArgsResult {
  const tokens = args.trim().split(/\s+/).filter((token) => token.length > 0);
  if (tokens.length === 0) return { ok: false, reason: "missing" };
  if (tokens.length > 1) return { ok: false, reason: "too_many" };

  const [token] = tokens;
  if (!/\p{L}/u.test(token)) return { ok: false, reason: "no_letter" };

  // Same limit as a /collect label.
  const item = token.toLowerCase();
  if (item.length > MAX_LABEL_LENGTH) return { ok: false, reason: "label_too_long" };

  return { ok: true, item };
}
