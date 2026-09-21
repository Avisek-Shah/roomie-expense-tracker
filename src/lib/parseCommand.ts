import { parseSegment, type ProblemReason } from "./parseMessage";

export const MAX_LABEL_LENGTH = 40;

export type CommandProblemReason = ProblemReason | "label_too_long" | "empty";

export type CommandArgsResult =
  | { ok: true; amount: string; label: string }
  | { ok: false; reason: CommandProblemReason };

// Lowercase so "Grocery" and "grocery" name the same collection.
function normalizeLabel(description: string): string {
  return description.toLowerCase().trim().replace(/\s+/g, " ");
}

// Same rule as an expense: one number is the amount, the rest is the label.
export function parseCommandArgs(args: string): CommandArgsResult {
  if (args.trim().length === 0) return { ok: false, reason: "empty" };

  const parsed = parseSegment(args);
  if (typeof parsed === "string") return { ok: false, reason: parsed };

  const label = normalizeLabel(parsed.description);
  if (label.length > MAX_LABEL_LENGTH) return { ok: false, reason: "label_too_long" };

  return { ok: true, amount: parsed.amount, label };
}
