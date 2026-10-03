import type { Prisma } from "../generated/prisma/client";
import { bsMonthName, formatBsDay } from "./bs";
import { type CommandProblemReason, MAX_LABEL_LENGTH } from "./parseCommand";
import type { ParsedItem, Problem, ProblemReason } from "./parseMessage";
import type { LinkResult } from "./rooms";
import { lastedDays, type SwapProblemReason } from "./swaps";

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
- Please keep chat out of this group: a message with a single number in it (like "coming in 5 min") is saved as an expense.

Collections and payments:
- One person creates the month's collection (amount is per person): /collect grocery 1500
- Months follow the Nepali calendar (BS): a collection belongs to the BS month it was created in.
- Everyone records their own payment: /paid 1500 grocery   (partial payments add up)
- Paid a shared bill for everyone? Post it as a normal expense (1078 wifi); the others then /paid their share.
- Typo in /paid? Edit the message. To remove it, edit it to "cancel".

/new <item>: a fresh one went into use today (like /new gas). Send it on the day you start it, not the day you buy it.

/dashboard: get the link to your room's dashboard.`;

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
  return formatEditNotApplied(formatReject(problems));
}

export function formatEditNotApplied(reply: string): string {
  return `Edit not applied, old values kept.\n${reply}`;
}

export const COLLECT_FORMAT = "/collect <label> <amount each>";
export const PAID_FORMAT = "/paid <amount> <label>";

// A command has a label, not a description, so some hints read differently.
const COMMAND_HINTS: Record<CommandProblemReason, string> = {
  ...PROBLEM_HINTS,
  no_amount: "no amount found",
  no_description: "missing the collection name",
  empty: "nothing after the command",
  label_too_long: `the name is too long (max ${MAX_LABEL_LENGTH} characters)`,
};

type CollectionSummary = { label: string; month: string; amountPerPerson: Prisma.Decimal };

// No argument keeps every digit but drops trailing zeros: 1500, 269.5.
function money(amount: Prisma.Decimal): string {
  return amount.toFixed();
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatCommandReject(reason: CommandProblemReason, format: string): string {
  return `Nothing was saved. ${capitalize(COMMAND_HINTS[reason])}. Format: ${format}`;
}

export function formatCollectionCreated(collection: CollectionSummary): string {
  return `Created: ${collection.label}, ${money(collection.amountPerPerson)} each for ${bsMonthName(collection.month)}`;
}

export function formatCollectionExists(collection: CollectionSummary): string {
  return `There's already a "${collection.label}" collection for ${bsMonthName(collection.month)} (${money(collection.amountPerPerson)} each). Nothing changed.`;
}

export function formatPaymentStatus(
  name: string,
  collection: CollectionSummary,
  paid: Prisma.Decimal,
): string {
  const due = collection.amountPerPerson;
  const status = `${name}: ${collection.label} (${bsMonthName(collection.month)}), ${money(paid)} of ${money(due)}`;

  if (paid.lt(due)) return `${status}, ${money(due.minus(paid))} still to pay`;
  if (paid.eq(due)) return `${status}, paid in full`;
  return `${status}, paid in full (${money(paid.minus(due))} extra)`;
}

export function formatPaymentUpdated(
  name: string,
  collection: CollectionSummary,
  paid: Prisma.Decimal,
): string {
  return `Updated: ${formatPaymentStatus(name, collection, paid)}`;
}

export function formatPaymentRemoved(amount: Prisma.Decimal, label: string): string {
  return `Removed your payment of ${money(amount)} for ${label}.`;
}

export const COLLECTION_EDIT_TEXT =
  "Collections can't be changed by editing. Ask the person who runs Roomly to fix it.";

export function formatUnknownCollection(
  label: string,
  month: string,
  monthCollections: { label: string; month: string }[],
): string {
  if (monthCollections.length === 0) {
    return `There are no collections for ${bsMonthName(month)} yet. Create one with: ${COLLECT_FORMAT}`;
  }

  const open = monthCollections.map((collection) => `${collection.label} (${bsMonthName(collection.month)})`);
  return `I don't see a "${label}" collection. Open collections: ${open.join(", ")}. To create one: ${COLLECT_FORMAT}`;
}

export function formatCollectionNotCreated(label: string, month: string): string {
  return `Nothing was saved. You've paid every "${label}" collection, and there's none for ${bsMonthName(month)} yet. Create it first: /collect ${label} <amount each>`;
}

export const NEW_FORMAT = "/new <item>";

const SWAP_HINTS: Record<SwapProblemReason, string> = {
  missing: `Use: ${NEW_FORMAT}`,
  too_many: `Use one word: ${NEW_FORMAT}`,
  no_letter: `The item needs a letter: ${NEW_FORMAT}`,
  label_too_long: `The item is too long (max ${MAX_LABEL_LENGTH} characters): ${NEW_FORMAT}`,
};

export function formatSwapHint(reason: SwapProblemReason): string {
  return SWAP_HINTS[reason];
}

export function formatSwapFirst(item: string): string {
  return `${item}: first record saved. Send /new ${item} again when the next one starts.`;
}

export function formatSwapLasted(item: string, days: number, from: string, to: string): string {
  const lasted = days === 1 ? "1 day" : `${days} days`;
  return `${item}: new one started. The previous one lasted ${lasted} (${from} to ${to}).`;
}

export function formatSwapSameDay(item: string): string {
  return `${item}: same day as the previous one. Saved, 0 days. If that was a mistake, edit your message to: cancel`;
}

/** The reply for a saved swap. `swapDates` run oldest first and end with this swap. */
export function formatSwapSaved(item: string, swapDates: Date[]): string {
  const days = lastedDays(swapDates).at(-1);
  if (days === undefined) return formatSwapFirst(item);
  if (days === 0) return formatSwapSameDay(item);

  const latest = swapDates.at(-1)!;
  // The year shows only when the earlier swap was in another BS year
  const [from, to] = swapDates.slice(-2).map((date) => formatBsDay(date, latest));
  return formatSwapLasted(item, days, from, to);
}

export function formatSwapUpdated(reply: string): string {
  return `Updated: ${reply}`;
}

export function formatSwapRemoved(item: string): string {
  return `Removed /new ${item} from that message.`;
}

function loginLink(slug: string, appUrl: string): string {
  return new URL(`/login?room=${slug}`, appUrl).toString();
}

function setupLink(appUrl: string): string {
  return new URL("/setup", appUrl).toString();
}

export function formatLinkResult(result: LinkResult, appUrl: string): string {
  if (result.kind === "expired") {
    return `This setup link has expired or was already used. Make a new one: ${setupLink(appUrl)}`;
  }

  const { slug } = result;
  switch (result.kind) {
    case "created":
      return `✅ Roomly is connected. This group is the room "${slug}".\nLog in: ${loginLink(slug, appUrl)}\nSend expenses like: 200 milk. Type /help for more.`;
    case "claimed":
      return `✅ This group is now the room "${slug}". Your old records are kept.\nLog in: ${loginLink(slug, appUrl)}`;
    case "reset":
      return `🔑 New password set for "${slug}". Everyone needs to log in again:\n${loginLink(slug, appUrl)}`;
    case "nameTaken":
      return `Another room already uses the name "${slug}". Make a new setup link with another name: ${setupLink(appUrl)}`;
    case "otherRoom":
      return `This group is already the room "${slug}". To reset its password, set up again with that name: ${setupLink(appUrl)}`;
  }
}

export function formatDashboardLink(slug: string | null, appUrl: string): string {
  if (!slug) return `This group has no dashboard login yet. A group admin can set one up: ${setupLink(appUrl)}`;
  return `Dashboard for "${slug}": ${loginLink(slug, appUrl)}`;
}

export function formatSetupHint(appUrl: string): string {
  return `Hi! I track a room's shared expenses. Add me to your group and connect it here: ${setupLink(appUrl)}`;
}

// Telegram shows anonymous admins as a bot, so their admin rights cannot be checked
export const ADMINS_ONLY_TEXT =
  "Only a group admin can connect Roomly. If you post as an anonymous admin, turn that off and try again.";
