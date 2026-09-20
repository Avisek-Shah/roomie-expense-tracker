/**
 * Roomly message parser.
 *
 * The parser understands structure (numbers, separators), never meaning
 * (words). It has no Telegram, Prisma or I/O imports so it can be unit tested
 * with a plain string. When it is unsure it refuses the whole message instead
 * of guessing, because guessing with money is worse than asking again.
 */

export type ProblemReason =
  | "no_amount"
  | "multiple_numbers"
  | "no_description"
  | "zero_or_negative"
  | "too_many_decimals"
  | "too_large";

/** `amount` stays a string so a JS float never touches the money value. */
export type ParsedItem = { index: number; amount: string; description: string };

export type Problem = { segment: string; reason: ProblemReason };

export type ParseResult =
  | { kind: "ignore" }
  | { kind: "expenses"; items: ParsedItem[] }
  | { kind: "reject"; problems: Problem[] };

/**
 * Split on newlines and on commas, except a comma sitting directly between two
 * digits: that one is a thousands separator, so `1,200` stays a single number.
 */
const SEGMENT_SEPARATOR = /\r?\n|(?<!\d),|,(?!\d)/;

/** `Rs`, `Rs.`, `NPR` or `रु` written directly before a number. */
const CURRENCY_PREFIX = /(?<![A-Za-z])(?:Rs\.?|NPR|रु)\s*(?=\d)/gi;

/** `/-` written directly after a number, as in `200/- milk`. */
const CURRENCY_SUFFIX = /(?<=\d)\/-/g;

/** Sentence punctuation that may trail a number, as in `200 milk.` */
const TRAILING_PUNCTUATION = /[.!?]+$/;

/** A token that is nothing but a number: `1,200`, `12.50` and `-50` qualify, `5kg` does not. */
const STANDALONE_NUMBER = /^-?\d+(,\d+)*(\.\d+)?$/;

/** Separators that may be left dangling once the amount is removed. */
const DESCRIPTION_EDGE = /^[\s\-:;.,]+|[\s\-:;.,]+$/g;

/** `Decimal(12, 2)` keeps 2 decimal places; more would be silently rounded. */
const MAX_DECIMAL_PLACES = 2;

/** `Decimal(12, 2)` holds 10 integer digits, so 10,000,000,000 overflows it. */
const MAX_INTEGER_DIGITS = 10;

/**
 * Checks the amount with string operations only. Float math would be the very
 * problem `Decimal(12, 2)` was introduced to avoid.
 */
function checkAmount(raw: string): ProblemReason | null {
  const plain = raw.replace(/,/g, "");

  if (plain.startsWith("-")) return "zero_or_negative";

  const [integerPart, decimalPart = ""] = plain.split(".");
  if (/^0*$/.test(integerPart) && /^0*$/.test(decimalPart)) return "zero_or_negative";

  if (decimalPart.length > MAX_DECIMAL_PLACES) return "too_many_decimals";

  const significantDigits = integerPart.replace(/^0+/, "");
  if (significantDigits.length > MAX_INTEGER_DIGITS) return "too_large";

  return null;
}

/**
 * Parses one segment, which is one expense: exactly one number anywhere in it,
 * plus everything else as the description.
 */
export function parseSegment(
  segment: string,
): { amount: string; description: string } | ProblemReason {
  const cleaned = segment.replace(CURRENCY_PREFIX, "").replace(CURRENCY_SUFFIX, "");
  const tokens = cleaned.split(/\s+/).filter((token) => token.length > 0);

  const numberPositions = tokens
    .map((token, position) => ({ token, position }))
    .filter(({ token }) => STANDALONE_NUMBER.test(token.replace(TRAILING_PUNCTUATION, "")));

  if (numberPositions.length === 0) return "no_amount";
  if (numberPositions.length > 1) return "multiple_numbers";

  const raw = numberPositions[0].token.replace(TRAILING_PUNCTUATION, "");
  const problem = checkAmount(raw);
  if (problem) return problem;

  const description = tokens
    .filter((_, position) => position !== numberPositions[0].position)
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(DESCRIPTION_EDGE, "");

  if (description.length === 0) return "no_description";

  return { amount: raw.replace(/,/g, ""), description };
}

/**
 * Parses a whole message into one of three outcomes: ignore it, save every
 * item, or reject the whole message. A message is never saved in part.
 */
export function parseMessage(text: string): ParseResult {
  const trimmed = text.trim();

  // A bot command or a message with no digit at all is ordinary chat.
  if (trimmed.startsWith("/") || !/\d/.test(trimmed)) return { kind: "ignore" };

  const segments = trimmed
    .split(SEGMENT_SEPARATOR)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);

  if (segments.length === 0) return { kind: "ignore" };

  const items: ParsedItem[] = [];
  const problems: Problem[] = [];

  segments.forEach((segment, index) => {
    const parsed = parseSegment(segment);
    if (typeof parsed === "string") {
      problems.push({ segment, reason: parsed });
      return;
    }
    items.push({ index, ...parsed });
  });

  if (problems.length > 0) return { kind: "reject", problems };

  return { kind: "expenses", items };
}
