export type ParsedExpense = {
  amount: number;
  description: string;
};

const EXPENSE_PATTERN = /^(\d+(?:\.\d+)?)\s+(.+)$/;

/** `amount` is stored as `Decimal(12, 2)`, which holds 10 integer digits. */
const MAX_AMOUNT = 10_000_000_000;

/** `amount` is stored as `Decimal(12, 2)`, which keeps 2 decimal places. */
const MAX_DECIMAL_PLACES = 2;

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

  const rawAmount = match[1];

  // Reject extra decimal places instead of letting the database silently round
  // them, which would turn `200.505` into a different expense than was typed.
  const decimals = rawAmount.split(".")[1];
  if (decimals && decimals.length > MAX_DECIMAL_PLACES) return null;

  const amount = Number.parseFloat(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  // Reject amounts the column cannot hold; the database would throw a numeric
  // overflow, which reaches the user as a silently dropped message.
  if (amount >= MAX_AMOUNT) return null;

  return { amount, description: match[2].trim() };
}
