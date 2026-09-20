export type ParsedExpense = {
  amount: number;
  description: string;
};

const EXPENSE_PATTERN = /^(\d+(?:\.\d+)?)\s+(.+)$/;

/**
 * Parses a Telegram message into an expense.
 *
 * Expects the fixed `<amount> <description>` format, e.g. `150 eggs`.
 * Returns `null` for anything else, which is the caller's signal to ignore
 * the message. Intentionally free of Telegram and Prisma imports so it can be
 * unit tested with a plain string.
 */
export function parseExpenseMessage(text: string): ParsedExpense | null {
  const match = EXPENSE_PATTERN.exec(text.trim());
  if (!match) return null;

  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  return { amount, description: match[2].trim() };
}
