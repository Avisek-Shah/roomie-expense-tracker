import type { ParsedItem, Problem, ProblemReason } from "./parseMessage";

/**
 * Every piece of text the bot sends lives here, so `/help` and the error
 * replies cannot drift apart. Plain text only: no Markdown parse mode, so a
 * stray `_` or `*` in someone's message can never break a reply.
 */

export const HELP_TEXT = `Roomly: how to add expenses

Type the amount and what it was for:
200 milk

Several items? Use commas or new lines:
110 sabji, 200 chicken, 10 dhaniya

The amount can also come last or in the middle:
sabji 110
aasti ko 200 ko aalu

Good to know:
- One price per item. Write units together (2kg aalu 200, not 2 kg aalu 200).
- 1,200 and 12.50 both work.
- 👍 on your message = saved. If I reply with a problem, nothing was saved: fix it and send the whole message again.
- Made a typo? Edit your message and I'll update it. To cancel an expense, edit the message to "cancel". (Deleting a message does not cancel it.)
- Expenses are dated when you send the message. Words like "aasti" are just notes.
- Please keep chat out of this group: a message with a single number in it (like "coming in 5 min") is saved as an expense.`;

/** Sent when the 👍 reaction fails, for example in a group that blocks reactions. */
export const SAVED_FALLBACK_TEXT = "Saved ✓";

/** Longest quoted segment in a reject reply, so one long line cannot flood the chat. */
const MAX_SEGMENT_LENGTH = 60;

const PROBLEM_HINTS: Record<ProblemReason, string> = {
  no_amount: "no amount found (write it like: 200 chicken)",
  multiple_numbers: "more than one number (write units together: 2kg aalu 200)",
  no_description: "no description (what was it for? e.g. 200 milk)",
  zero_or_negative:
    "amount is zero or negative (amounts must be above 0; refunds are not supported yet)",
  too_many_decimals: "too many decimal places (max 2 decimals)",
  too_large: "amount is too large (that amount looks too big; check for a typo)",
};

function truncate(segment: string): string {
  if (segment.length <= MAX_SEGMENT_LENGTH) return segment;
  return `${segment.slice(0, MAX_SEGMENT_LENGTH - 1)}…`;
}

/** Turns one problem into the line the group sees, quoting what could not be read. */
export function describeProblem(problem: Problem): string {
  return `• "${truncate(problem.segment)}": ${PROBLEM_HINTS[problem.reason]}`;
}

/** The whole reply for a rejected message. Nothing from that message was saved. */
export function formatReject(problems: Problem[]): string {
  return [
    "Nothing was saved. I couldn't read:",
    ...problems.map(describeProblem),
    "Fix it and send the whole message again.",
  ].join("\n");
}

/** The reply after an edited message replaced its old items. */
export function formatUpdated(items: ParsedItem[]): string {
  const summary = items.map((item) => `${item.amount} ${item.description}`).join(", ");
  return `Updated: ${summary}`;
}

/** The reply after a message was edited into something with no expense in it. */
export function formatRemoved(count: number): string {
  return `Removed ${count} expense(s) from that message.`;
}

/**
 * The reply when an edit cannot be read. Unlike a new message, an unreadable
 * edit changes nothing, so the group is told the old values still stand.
 */
export function formatEditReject(problems: Problem[]): string {
  return `Edit not applied, old values kept.\n${formatReject(problems)}`;
}
