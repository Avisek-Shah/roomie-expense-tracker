// Self-check for references/fixtures.json, and a tiny reference for the right approach:
// UTC arithmetic on a fixed +05:45 offset, integer cents for money, no local getters.
// Run: node scripts/check_fixtures.mjs   (try TZ=UTC, TZ=Asia/Kathmandu, TZ=America/New_York)
import { readFileSync } from "node:fs";

const fx = JSON.parse(readFileSync(new URL("../references/fixtures.json", import.meta.url), "utf8"));
const DAY = 86_400_000;
const OFFSET = fx.offsetMinutes * 60_000;
const lens = fx.monthLengths["2083"];
const pad = (n) => String(n).padStart(2, "0");
let failures = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    failures++;
    console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
};

// Day number (days since 1970-01-01) of Kathmandu midnight at the start of 1 Baisakh 2083.
const [ey, em, ed] = fx.monthStarts2083[0].startAd.split("-").map(Number);
const epochDay = Date.UTC(ey, em - 1, ed) / DAY;
const startDay = (month) => epochDay + lens.slice(0, month - 1).reduce((a, b) => a + b, 0);
const dayToYmd = (d) => new Date(d * DAY).toISOString().slice(0, 10);
const kathmanduDay = (instantMs) => Math.floor((instantMs + OFFSET) / DAY);
const bsMonthOf2083 = (instantMs) => {
  const d = kathmanduDay(instantMs);
  for (let m = 12; m >= 1; m--) if (d >= startDay(m)) return d < startDay(12) + lens[11] ? `2083-${pad(m)}` : "2084-01";
  return "2082-12";
};
const monthStartUtc = (month) => startDay(month) * DAY - OFFSET;

fx.monthStarts2083.forEach((r, i) => {
  eq(`${r.key} start`, dayToYmd(startDay(i + 1)), r.startAd);
  eq(`${r.key} length`, lens[i], r.length);
});
eq("year length 2083", lens.reduce((a, b) => a + b, 0), fx.yearLengths["2083"]);

for (const a of fx.anchors) {
  const d = Date.UTC(...a.ad.split("-").map((v, i) => (i === 1 ? Number(v) - 1 : Number(v)))) / DAY;
  let m = 12;
  while (startDay(m) > d) m--;
  eq(`anchor ${a.ad}`, `2083-${pad(m)}-${pad(d - startDay(m) + 1)}`, a.bs);
}

for (const r of fx.instants) {
  const ms = Date.parse(r.utc);
  if (r.bsMonth) eq(`instant ${r.utc}`, bsMonthOf2083(ms), r.bsMonth);
}
for (const b of fx.monthBounds) {
  const m = Number(b.key.slice(5));
  eq(`bounds start ${b.key}`, new Date(monthStartUtc(m)).toISOString(), b.startUtc);
  eq(`bounds end ${b.key}`, new Date(monthStartUtc(m) + lens[m - 1] * DAY).toISOString(), b.endExclusiveUtc);
}

const valid = (ymd) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return y === 2083 && m >= 1 && m <= 12 && d >= 1 && d <= lens[m - 1];
};
fx.invalidDates.forEach((s) => eq(`invalid ${s}`, valid(s), false));
fx.validEdgeDates.forEach((s) => eq(`valid ${s}`, valid(s), true));

const cents = (s) => BigInt(s.replace(".", ""));
const fmt = (c) => `${c < 0n ? "-" : ""}${(c < 0n ? -c : c) / 100n}.${pad(Number((c < 0n ? -c : c) % 100n))}`;
const ex = fx.settlementExample;
const month = (iso) => {
  const k = bsMonthOf2083(Date.parse(iso));
  return k;
};
for (const [key, want] of Object.entries(ex.expected)) {
  const m = Number(key.slice(5));
  const start = monthStartUtc(m);
  const end = start + lens[m - 1] * DAY;
  let opening = cents(ex.openingBalance), paidIn = 0n, spent = 0n;
  for (const p of ex.payments) {
    const t = Date.parse(p.paidAt);
    if (t < start) opening += cents(p.amount);
    else if (t < end) paidIn += cents(p.amount);
  }
  for (const e of ex.expenses) {
    const t = Date.parse(e.createdAt);
    if (t < start) opening -= cents(e.amount);
    else if (t < end) spent += cents(e.amount);
  }
  eq(`settlement ${key}`, { opening: fmt(opening), paidIn: fmt(paidIn), spent: fmt(spent), closing: fmt(opening + paidIn - spent) }, want);
}
for (const e of ex.expenses) eq(`expense ${e.id} month`, month(e.createdAt), e.month);
for (const p of ex.payments) eq(`payment ${p.id} month`, month(p.paidAt), p.month);

const r0 = fx.rounding[0];
const each = (cents(r0.spent) + 3n) / 4n;
eq("rounding each", fmt(each), r0.eachRoundedUp);
eq("rounding sum", fmt(each * 4n), r0.sumOfShares);
eq("rounding leftover", fmt(each * 4n - cents(r0.spent)), r0.leftoverStaysInPot);

console.log(failures === 0 ? `OK (TZ=${process.env.TZ ?? "default"})` : `${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
