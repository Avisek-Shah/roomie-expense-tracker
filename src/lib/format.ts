import type { Prisma } from "../generated/prisma/client";
import { kathmanduDay } from "./collections";
import { KATHMANDU_OFFSET_MS } from "./months";
import { daysBetween, formatDayMonth } from "./swaps";

// A fixed table, so the output never depends on the server's locale data
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatMoney(amount: Prisma.Decimal): string {
  const [whole, paisa] = amount.toFixed(2).split(".");
  return `Rs ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${paisa}`;
}

export function formatTime(date: Date): string {
  const local = new Date(date.getTime() + KATHMANDU_OFFSET_MS);
  const hours = local.getUTCHours();
  const minutes = String(local.getUTCMinutes()).padStart(2, "0");
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

export function formatDayLabel(date: Date, now: Date): string {
  const day = kathmanduDay(date);
  const age = daysBetween(day, kathmanduDay(now));
  if (age === 0) return "Today";
  if (age === 1) return "Yesterday";
  const weekday = WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
  return `${weekday} ${formatDayMonth(day)}`;
}

export function formatWhen(date: Date, now: Date): string {
  const label = formatDayLabel(date, now);
  const joiner = label === "Today" || label === "Yesterday" ? " " : ", ";
  return `${label}${joiner}${formatTime(date)}`;
}

// The bot can store an empty display name, so treat "" as missing
export function displayName(user: { displayName: string | null; username: string | null }): string {
  return user.displayName || user.username || "Someone";
}

export function initials(name: string): string {
  return Array.from(name)[0]?.toUpperCase() ?? "?";
}
