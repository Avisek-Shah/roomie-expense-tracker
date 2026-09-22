# Roomly Dashboard: Design Plan

Version 1 · 22 Sep 2026 · Built from: the page/PWA spec, three mobile mockup files (Pot & Dues, Expenses & Detail, Lasts & More) and `roomly-favicon.ico`.

---

## 1. Decisions and assumptions

You didn't answer the three open questions, so this plan uses the defaults below. Each one is isolated, so reversing it only touches the section named.

| # | Decision | Default used | Why | If you disagree, change |
|---|---|---|---|---|
| D1 | Navigation | **Spec:** Home · Expenses · Collections · Supplies | The spec is the later, deliberate document and ties every page to one roommate question. The mockups' "Pot" and "More" tabs bundle features the read-only scope excludes. | §6.2, §8 |
| D2 | Mockup-only features | **Spec only.** Detail page, person filter, daily average, "Who owes whom", Roommates and Shops/loans are parked (see §3). | The spec says "no detail pages" and "read-only". Loans and Roommates also need data the bot doesn't store today. | §3 |
| D3 | Deliverable | This written plan, ready to become `UI_SPEC.md` or a Figma build list. | You asked for the plan; a prototype adds work you haven't confirmed. | §13 |
| D4 | Money and time format | **Spec:** `Rs 1,500.00`, `Today 8:10 AM`. The mockups show `Rs 1,500` and `6:10 pm`. | The spec is precise and includes a rule (one helper, Decimal string). | §9 |
| D5 | Month switcher | ◀ label ▶ arrows, not the mockups' dropdown | The spec puts the month in the URL, and arrows suit thumbs and back-button behavior. | §6.4 |
| D6 | Visual language | From the mockups (soft cards, avatar circles, chips) with the **brand colors taken from your icon** | The mockups use generic theme variables. The icon gives Roomly its own identity. | §4 |

---

## 2. What each source contributes

| Source | Used for | Not used for |
|---|---|---|
| **Spec document** | Page list, navigation, layout rules, data rules, PWA, scope and phasing | — |
| **Pot & Dues mockup** | Progress-bar card, person rows with avatar + chip, "Extra collections" idea, footer-style help text | "Pot" as a page name, Dues screen, Shops/loans |
| **Expenses & Detail mockup** | Stat cards, day headings, row anatomy (icon · text · amount), the "fix it in Telegram" info box | Person filter, daily average, detail screen, count badges on multi-item rows |
| **Lasts & More mockup** | Supplies card anatomy (icon, day chip, "Started …" line), the "/new gas" hint copy | Bar charts and averages, the More menu, Roommates, "How to message the bot" |
| **Favicon (`.ico`)** | Brand blue `#3958FA`, brand green `#39B395`, mark shape (house + chat bubble + coin), icon set | — |

**Icon findings**
- The mark is a blue house containing a chat bubble, with a green `$` coin. That reads as *home + Telegram + money*, which is exactly the product.
- The `.ico` contains 16, 32, 48, 64, 128 and **256 px** only. The 512 px PWA icon can't be made sharply from it. Redraw the mark as SVG (three simple shapes) or supply the original artwork.
- The mark sits on a light-gray rounded square. For a maskable icon, use a full-bleed square instead (see §11).

---

## 3. Reconciling the mockups with the spec

| Mockup element | Decision | Reason / what would change |
|---|---|---|
| Tabs: Home, Expenses, **Pot**, **More** | **Replace** with Home, Expenses, Collections, Supplies | D1. Everything under "More" becomes a top-level page or is parked. |
| "Pot" screen (grocery list, extra collections) | **Becomes Collections** | One card per collection, so grocery and extras are the same component. |
| "Due" amber chip | **Rename "Owes"** | Wording matches the bot (spec). |
| Expense **detail** screen | **Drop** | Spec: no detail pages. The row already shows who, when and what. Original message is a *Later* candidate. |
| Person filter chips (All · A · B · C · D) | **Later** | Spec lists it under *Later*. Chip style is kept in the component library for that day. |
| "Daily average" stat card | **Later** | Not in the spec; the month summary line covers "how much". |
| Multi-item count badge (`2`, `3`) in row icon | **Drop** | Spec: multi-item messages show as separate rows. |
| Supplies bars and "33 days average" | **Later** | Spec: "average days on Supplies" is "not worth it". Bars fit the Recharts item in *Later*. |
| "Who owes whom" (Dues) | **Drop for now** | Spec's "Still owed" on Home covers unpaid collections. Peer-to-peer debts are a new data concept. |
| Shops / gas cylinder "on loan" | **Drop for now** | Not in the data model; needs a product decision. |
| Roommates row | **Later** | Spec lists a members list under *Later*. |
| "Install Roomly" row | **Replace** | Handled by the browser install flow plus a one-off tip (§11). |
| "How to message the bot" | **Drop** | Empty states already show the exact command to send. |
| Money without decimals (`Rs 4,500`) | **Change** to `Rs 4,500.00` | D4. |
| 11 px chip and tab labels | **Raise to 12 px** | Readability and the touch-first brief. |
| 12 px card padding | **Raise to 16 px** | Room for 44 px targets. |

---

## 4. Brand and visual direction

**Feel:** calm, trustworthy, quick to scan. This is a glance-at-your-phone money screen, not a finance dashboard. Flat cards, generous space, one accent color, and green and red reserved for money status.

### 4.1 Color tokens (light mode)

Contrast was calculated, not estimated. Ratios are against the stated background (WCAG AA is 4.5:1 for text, 3:1 for large text and UI).

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` | `#F4F5F6` | Page background (matches the icon's tile) | — |
| `surface` | `#FFFFFF` | Cards, top bar, tab bar, sidebar | — |
| `border` | `#E3E5E9` | Card and row dividers | decorative |
| `text` | `#14171F` | Primary text | 16.4 on `bg` |
| `text-2` | `#5B6270` | Secondary text ("who · time") | 6.1 on white |
| `text-3` | `#6B7280` | Captions, placeholders | 4.8 on white |
| `brand` | `#3958FA` | Buttons, links, progress fill, active indicator (from the icon) | 5.3 (white text on it) |
| `brand-700` | `#2C45D9` | Brand-colored text, active tab label | 7.1 on white |
| `brand-50` | `#EEF1FF` | Active nav background, info tint | 6.3 with `brand-700` |
| `success` | `#0B7A5E` | "left" amount, Paid, Extra text | 5.3 on white |
| `success-bg` | `#E4F5EF` | Paid / Extra chip fill | 4.7 with `success` |
| `danger` | `#C4262E` | Over by, Owes text | 5.7 on white |
| `danger-bg` | `#FDECEC` | Over-budget box, Owes chip fill | 5.0 with `danger` |
| `warning` | `#8A5100` | Partial text | 6.5 on white |
| `warning-bg` | `#FFF3D6` | Partial chip fill | 5.9 with `warning` |
| `track` | `#D5D9E0` | Progress bar track | decorative (words carry meaning) |

**Rules**
- The icon's own green `#39B395` is **only 2.6:1 on white**, so it never carries text. Use it for the logo and decorative fills. Money text uses `success`.
- Never rely on color alone: every status has an icon and a word (§7.5).
- Dark mode is *Later*. Define the tokens as CSS variables now so it needs no refactor. A tested starting pair: text `#ECEEF3` on `#0F1218` (16.2), brand text `#8FA2FF` on `#0F1218` (7.8).

### 4.2 Typography

| Style | Size / line | Weight | Used for |
|---|---|---|---|
| `display` | 32 / 40 | 600 | Pot amount ("Rs 3,240.00") |
| `title` | 20 / 28 | 600 | Page-level headings, month label |
| `section` | 14 / 20 | 600, uppercase tracking +4% | Card labels ("POT LEFT", "STILL OWED") |
| `body` | 16 / 24 | 400 | Row primary text, inputs (16 px prevents iOS zoom on focus) |
| `body-2` | 14 / 20 | 400 | Secondary text |
| `caption` | 12 / 16 | 500 | Chips, tab labels, day headings |
| `mono` | 14 / 20 | 500 | Bot commands (`/collect extra 450`) |

- Font: **Inter** via `next/font`, self-hosted, system-UI fallback. Add **Noto Sans Devanagari** as a fallback, because descriptions and names come from Telegram and may include Nepali script.
- Numbers: every money value uses `tabular-nums` and right alignment.
- User text (descriptions, names) must wrap or truncate gracefully. Use 2-line clamp on mobile rows and single-line ellipsis in desktop table cells with a `title` attribute.

### 4.3 Space, shape, elevation, motion

- **Spacing:** 4 px base: 4 · 8 · 12 · 16 · 24 · 32 · 48.
- **Page padding:** 16 px on mobile, 24 px on desktop. **Gap between cards:** 12 px on mobile, 16 px on desktop.
- **Radius:** card 12 · chip 8 · button and input 10 · avatar full.
- **Elevation:** none. Cards are flat with a 1 px `border`. The only shadow is a hairline under the sticky top bar once scrolled.
- **Motion:** only two: a 150 ms fade on refresh completion and a spinner on the Refresh button. Respect `prefers-reduced-motion`.
- **Icons:** Tabler Icons (the mockups already use them), 24 px in nav and 20 px inline, 1.75 px stroke.

| Where | Icon |
|---|---|
| Home / Expenses / Collections / Supplies | `home` · `receipt` · `wallet` · `package` |
| Supply items | gas `flame`, rice `shopping-bag` (from the mockups), fallback `package` |
| Status | Paid `check` · Partial `exclamation-mark` · Owes `minus` · Extra `plus` |
| Actions | `refresh`, `chevron-left`, `chevron-right`, `info-circle` |

---

## 5. Layout system

| | Mobile (under 768 px) | Desktop (768 px and up) |
|---|---|---|
| Navigation | Bottom tab bar, 4 tabs | Left sidebar, 4 links, 240 px |
| Top bar | 56 px: logo mark + "Roomly" left, contextual control right | Hidden; the sidebar carries the brand. Month switcher moves into the page header. |
| Content width | Full, 16 px padding | Centered, max 1000 px |
| Columns | 1 | Home 2, Collections 2, Expenses 1 (table), Supplies 2 |
| Safe areas | `padding-bottom: env(safe-area-inset-bottom)` on the tab bar; `env(safe-area-inset-top)` on the top bar | n/a |

**Principle: one layout that stretches.** A list row is one markup. On mobile it stacks; from 768 px, CSS grid turns it into columns (see §7.3). No duplicated mobile and desktop components.

Design frames: mobile **390 × 844**, desktop **1440 × 900**. Also check 360 px wide (small Android) so nothing breaks.

---

## 6. Page structure

### 6.1 Sitemap

```
/login              password gate (before deploy)
/                   Home          How much is left? Does anyone owe?
/expenses           Expenses      What did we spend, and who bought it?   ?month=YYYY-MM
/collections        Collections   Did I pay my share? Who hasn't?         ?month=YYYY-MM
/supplies           Supplies      How long did the gas last?
(error, not-found)  friendly screens
```

Everything is read-only. The screens never contain forms except Login.

### 6.2 Shell (same on every page)

```
MOBILE                                  DESKTOP ≥768
+-----------------------------+         +--------+-------------------------+
| [logo] Roomly     [control] |         | [logo] |   (content, max 1000px) |
+-----------------------------+         | Roomly |                         |
|                             |         |        |                         |
|      page content           |         | Home   |                         |
|      (scrolls)              |         | Expen. |                         |
|                             |         | Collec.|                         |
+-----------------------------+         | Suppl. |                         |
| Home  Expen.  Collec. Suppl.|         |        |                         |
+-----------------------------+         +--------+-------------------------+
```

- Top bar's right slot: **Refresh** on Home; **Month switcher** on Expenses and Collections; empty on Supplies.
- Active state (tab and sidebar): brand-tinted background **plus** bold label **plus** a 3 px indicator, so it's not color alone. Set `aria-current="page"`.

### 6.3 Navigation states while phases roll out

Per the spec, don't ship dead tabs. Phase 3 has **no tab bar or sidebar**, only the top bar. The bar appears when Phase 4's pages exist.

### 6.4 Month switcher

`◀  October 2026  ▶`
- 44 × 44 arrow buttons; the label is `title`-size and not tappable.
- Default: the current Kathmandu month. The state lives in `?month=2026-10`, so back and shared links work.
- ▶ is **disabled on the current month**. There are no future months. ◀ stops at the first month with data (or is disabled with no history).
- An invalid or missing param falls back to the current month.
- Labels: `aria-label="Previous month"` / `"Next month"`; the label is announced through `aria-live="polite"`.

---

## 7. Component library (build these once)

Each component lists variants and states so Figma and code match.

### 7.1 TopBar
56 px, `surface`, hairline shadow on scroll. Left: 28 px logo mark + "Roomly" (`title`). Right: one control slot. States: default, scrolled.

### 7.2 TabBar / Sidebar
- **TabBar:** 4 equal tabs, 64 px + safe-area inset. Icon 24 px, label 12 px. Active: `brand-700` filled icon, bold label, 3 px top indicator.
- **Sidebar:** 240 px, logo top, links 44 px tall with icon + 16 px label. Active: `brand-50` fill, bold, 3 px left indicator.
- States: default, hover (sidebar), active, focus-visible.

### 7.3 Card
White, 1 px border, radius 12, padding 16. Optional header (`section` label + optional action link, e.g. "See all").

### 7.4 ListRow (one markup, two layouts)

```
Mobile (stacked)                    Desktop ≥768 (grid columns)
+---------------------------+       +---------+--------+------------------+-----------+
| milk              Rs 200.00 |     | Today   | Ram    | milk             | Rs 200.00 |
| Ram · Today 8:10 AM       |       | 8:10 AM |        |                  |           |
+---------------------------+       +---------+--------+------------------+-----------+
```

- Slots: `primary` · `secondary` · `amount` · `meta` (when) · optional `leading` (avatar or icon) · optional `trailing` (chip).
- Minimum height 56 px on mobile (≥ 44 px target if tappable), divider between rows.
- Variants: **expense** (what / who·time / amount), **payment** (who / collection·time / amount), **person** (avatar / name·date / chip), **owed** (name / collection label / amount).
- Desktop expense table uses real `<table>` semantics (sticky `<thead>`, `<tfoot>` total), driven by the same data. The mobile and desktop lists must not diverge in content.

### 7.5 StatusChip
Always **icon + word**, 12 px, 28 px tall, radius 8, never wraps.

| Status | Icon | Word | Colors | Row secondary text |
|---|---|---|---|---|
| Paid | `check` | Paid | `success` on `success-bg` | "Paid 3 Oct" |
| Partial | `exclamation-mark` | Partial | `warning` on `warning-bg` | "Rs 500.00 of Rs 1,500.00 · last paid 3 Oct" |
| Owes | `minus` | Owes | `danger` on `danger-bg` | "Owes Rs 1,500.00" |
| Extra | `plus` | Extra | `success` on `success-bg` | "Rs 200.00 extra · last paid 5 Oct" |

**Deviation from the spec to confirm:** the spec puts amounts inside the chip (`! 500 of 1,500`). That collides with the rule "always `Rs 1,500.00`, 2 decimals" and would wrap on a 360 px screen. This plan keeps the chip short and moves the full amount to the row's secondary line.

### 7.6 ProgressBar
6 px tall, radius 3, `track` background, `brand` fill. Use `role="progressbar"` with `aria-valuenow`/`max` and always sit next to text ("3 of 4 paid"). 100% turns the fill `success` and the text gains a ✓.

### 7.7 MonthSwitcher
See §6.4.

### 7.8 EmptyState
Muted brand icon, one sentence, the exact bot command in a `mono` block.
- Expenses: "No expenses in October yet. In the group, send: `200 milk`"
- Collections: "No collections in October. Create one in the group: `/collect grocery 1500`"
- Supplies: "Send `/new gas` when a fresh cylinder goes into use."

### 7.9 Supporting components
| Component | Notes |
|---|---|
| **PotCard** | `section` label, `display` amount, three summary lines (Opening, + Paid in, − Spent). Variants: positive, zero, negative. |
| **OverBudgetBox** | `danger-bg`, icon, "Collect Rs 450.00 each", `mono` line `/collect extra 450`. Only when negative. |
| **Banner** | Amber; "Outstanding from earlier months" on Collections. |
| **DayHeading** | `caption`, sticky under the top bar on mobile: Today / Yesterday / Mon 6 Oct. |
| **FooterNote** | `info-circle` + text, muted card. Reused for "To fix or remove an entry, edit the message in Telegram." |
| **SupplyCard** | Item icon, name, "In use since 8 Nov · day 12", "Last one lasted 38 days (1 Oct → 8 Nov)". |
| **RefreshButton + AutoRefresh** | See §10. |
| **Money** | Right-aligned, `tabular-nums`, built only from `formatMoney`. |
| **ErrorScreen** | Icon, title, one sentence, "Try again" and "Go home". |

---

## 8. Page specs

### 8.1 Home `/`  ·  Phase 3

**Mobile order:** PotCard → OverBudgetBox (if negative) → Still owed → Latest expenses → Latest payments → Supplies strip → "Updated 10:42 AM".

```
MOBILE                          DESKTOP ≥768
+---------------------+         +---------------------------+---------------------------+
| POT LEFT            |         | POT LEFT                  | Latest expenses  See all  |
| Rs 3,240.00 (green) |         | Rs 3,240.00               |  ...5 rows...             |
| Opening    1,000.00 |         | Opening / + Paid in / - Sp|                           |
| + Paid in 24,000.00 |         +---------------------------+ Latest payments  See all  |
| - Spent   21,760.00 |         | [Over-budget box]         |  ...5 rows...             |
+---------------------+         +---------------------------+                           |
| STILL OWED          |         | STILL OWED                |                           |
| Ram  Rs 269.50 wifi |         | Ram  Rs 269.50   wifi     |                           |
+---------------------+         +---------------------------+---------------------------+
| Latest expenses     |         | Supplies: Gas: day 12 · last one 38 days  (full width)|
| ...                 |         | Updated 10:42 AM                        [Refresh]     |
```

**States**

| State | Treatment |
|---|---|
| Positive or zero | Amount in `success` with a small ✓ and the words "left" |
| Negative | Card shows "Over by Rs 1,800.00" in `danger` with a `!` icon; OverBudgetBox appears directly below |
| Over-budget calc | `ceil(deficit ÷ number of roommates)`, whole rupees, shown as "Collect Rs 450.00 each" plus `/collect extra 450` |
| Nobody owes | "Everyone is paid up" with ✓ (no empty gap) |
| No expenses or payments | Row list replaced by a one-line EmptyState |
| Still owed | Lists every person's unpaid amount plus the collection label, across **all months** (arrears from earlier months appear here) |
| Data unavailable | Error screen. **Never show old numbers as current.** |

**Phase notes:** Phase 3 shows the latest **10** of each, without "See all" links and without the tab bar (per the spec's scope). Phase 4 changes this to **5 rows + "See all"** and adds the tab bar and the Supplies strip.

### 8.2 Expenses `/expenses`  ·  Phase 4

- Header: MonthSwitcher; summary line "Spent Rs 21,760.00 · 87 items".
- **Mobile:** newest first, grouped by DayHeading. Row: description left, amount right, "who · time" underneath.
- **Desktop:** table with columns **When · Who · What · Amount**. Sticky header; footer row "Month total" right-aligned.
- Multi-item messages: separate rows.
- No pagination. The month is the page.
- Footer: FooterNote "To fix or remove an entry, edit the message in Telegram."
- Empty: see §7.8.
- Later: person filter, using the mockups' chip style.

### 8.3 Collections `/collections`  ·  Phase 4

1. Banner "Outstanding from earlier months" (only if anyone still owes).
2. Collection cards, 1 column on mobile, 2 on desktop.
3. Payments list below (newest first): who · which collection · amount · time.

```
+---------------------------------------+
| Grocery · Rs 1,500.00 each            |
| 3 of 4 paid                           |
| [██████████████░░░░░]                 |
| (R) Ram    Paid 3 Oct        [✓ Paid] |
| (S) Sita   Rs 500.00 of...   [! Part.]|
| (M) Mina   Owes Rs 1,500.00  [− Owes] |
| (J) Jay    Paid 1 Oct        [✓ Paid] |
| ------------------------------------- |
| Collected Rs 4,500.00 of Rs 6,000.00  |
+---------------------------------------+
```

The person rows use the mockups' avatar circles (initials on `brand-50`). The card replaces the person × collection matrix, which is too wide for a phone.

### 8.4 Supplies `/supplies`  ·  Phase 4 (after swaps)

- One SupplyCard per item.
- History of finished ones as a plain `<details>` ("Show all"), newest first, so no JavaScript.
- Footnote: "Days count from one start to the next."
- Empty: see §7.8.
- The Home strip reuses the same numbers: "Gas: day 12 · last one 38 days".

### 8.5 Login `/login`  ·  before deploy

- Centered card: logo mark (64 px), "Roomly", one password field, one full-width 48 px button.
- Field: `type="password"`, `autocomplete="current-password"`, 16 px text.
- Wrong password: a plain error line with an icon under the field, `role="alert"`. No lockout messaging or hints.
- Success sets a ~90-day cookie. All other routes redirect here without it.
- Because the URL will be public, use a long passphrase.

### 8.6 Error and Not found
Friendly, in Roomly's tone. Error: "Something went wrong. Your data is safe, this just didn't load." plus Try again. Not found: "We couldn't find that page." plus Go home. Both use the shell if it exists and the icon mark.

---

## 9. Data-to-UI rules

| Rule | Detail |
|---|---|
| **Money** | One `formatMoney(decimalString)`. Output `Rs 1,500.00`, always 2 decimals, right-aligned, `tabular-nums`. Never a JS `number`. Negative pot renders as "Over by …", never as `-Rs`. |
| **Time** | One `formatKathmandu(date)`. Timezone `Asia/Kathmandu` (UTC+5:45, no DST). Absolute: `Today 8:10 AM`, `Yesterday 6:42 PM`, `Mon 6 Oct, 8:10 AM`. Render on the server so device timezone can't change it. "Today" and "Yesterday" use the Kathmandu day boundary. |
| **Wording** | Match the bot: *left*, *paid in*, *spent*. |
| **Status** | Icon + word, never color alone. |
| **Touch targets** | At least 44 px tall. |
| **Read-only** | No edit controls. Point to Telegram in the copy. |
| **Names** | People are those who have ever posted in the group. A roommate who has never posted won't appear yet. Show a one-line note on Collections if this is likely to confuse. |

---

## 10. Freshness and PWA behavior

- **Refresh button** with states: idle, "Refreshing…" (spinner, `aria-busy`), done ("Updated 10:42 AM" via `aria-live="polite"`).
- **AutoRefresh:** a tiny invisible client component that calls `router.refresh()` when the app returns to the foreground (`visibilitychange`).
- **No service worker. Never cache money data offline.** If offline support is ever added, cache only the shell and show "You're offline", not stale numbers.
- **Install tip (one line, shown once):** links opened inside Telegram use its built-in browser. Open in Chrome or Safari first, then install. iPhone: Share → Add to Home Screen.

---

## 11. Icons and manifest

| Asset | Spec |
|---|---|
| `favicon.ico` | Use the supplied file as-is (16–256 px included). |
| `icon-192.png`, `icon-512.png` | Purpose `any`. Redraw as SVG or use original artwork, because the `.ico` tops out at 256 px. |
| `icon-maskable-512.png` | Full-bleed `#F4F5F6` square with the mark scaled into the central ~65% safe zone. No rounded corners baked in. |
| `apple-touch-icon.png` (180 px) | Opaque, square, no baked corners; iOS rounds it. |
| `app/manifest.ts` | `name: "Roomly"`, `short_name: "Roomly"`, `start_url: "/"`, `display: "standalone"`, `background_color` and `theme_color` `#F4F5F6` (blends with the light top bar; `#3958FA` would clash with it) |

HTTPS is required (your ngrok URL works for testing). "Install app" appears in Chrome's menu without a service worker; verify on your own phone.

---

## 12. Accessibility checklist

- All text/background pairs in §4.1 meet WCAG AA.
- Status uses icon + word; progress bars have text equivalents.
- Focus ring: 2 px `brand`, 2 px offset, visible on every interactive element.
- Landmarks: `<header>`, `<nav aria-label="Main">`, `<main>`, and a skip-to-content link on desktop.
- Desktop expenses use a real `<table>` with `<th scope>`; mobile lists use `<ul>`.
- Works at 200% text zoom and 360 px width without horizontal scrolling. Tables scroll inside their own container only if unavoidable.
- `lang="en"`; wrap Devanagari user text with correct font fallback.
- Respect `prefers-reduced-motion`.

---

## 13. Figma build order

**Pages:** Foundations · Components · Mobile 390×844 · Desktop 1440×900 · States

1. **Foundations:** color variables (§4.1), type styles (§4.2), spacing/radius variables, the icon set.
2. **Components** (in this order, since each builds on the last): Money text → StatusChip → ProgressBar → Card → ListRow → EmptyState → MonthSwitcher → TopBar → TabBar → Sidebar → PotCard → OverBudgetBox → SupplyCard → Banner → FooterNote.
3. **Mobile frames:** Home · Home over-budget · Home empty · Expenses · Expenses empty · Collections · Collections empty · Supplies · Supplies empty · Login (error variant) · Error · Not found.
4. **Desktop frames:** Home · Expenses (table) · Collections · Supplies · Login.
5. Use Auto Layout everywhere; make ListRow a single component with a mobile and a desktop variant.

---

## 14. Delivery phases

| Phase | Ships | Design work needed |
|---|---|---|
| **3** | Home (pot, latest 10 expenses, latest 10 payments), error, not-found. No tab bar. | Foundations, PotCard, ListRow, TopBar, states of Home |
| **4** | Month switcher, Expenses, Collections, Still owed, over-budget hint, Supplies + Home strip; tab bar and sidebar; Home switches to 5 rows + "See all" | TabBar, Sidebar, MonthSwitcher, StatusChip, ProgressBar, SupplyCard, Banner |
| **Before deploy** | Login, webhook secret, hosted Postgres, manifest, icons, auto-refresh | Login frames, icon exports |
| **Later** | Dark mode, person filter, copy button for `/collect`, loading skeletons, Recharts chart, members list, supplies bars | Dark tokens, filter chips, skeletons |
| **Not worth it** | Editing from the UI, push notifications, search, categories, detail pages | — |

---

## 15. Open questions

1. **Navigation (D1):** confirm Home · Expenses · Collections · Supplies, or choose the mockups' Pot/More or the hybrid.
2. **Parked mockup features (D2):** any of the detail page, person filter, daily average, "Who owes whom", Roommates, Shops/loans you want promoted into scope? The last two need new data.
3. **Chip wording (§7.5):** OK to keep amounts out of the chip and on the secondary line?
4. **Home row count:** the spec says 5 rows in the layout section and 10 in the Phase 3 scope. This plan uses 10 in Phase 3 and 5 from Phase 4.
5. **Roommate count:** the over-budget rule says "÷ 4". Should the UI divide by the actual number of members instead of a hard-coded 4?
6. **Lakh grouping:** Nepali convention groups as `1,50,000`, and the spec's `Rs 1,500.00` doesn't settle it. It only matters at Rs 100,000 and above.
7. **Refresh placement:** the wireframe puts Refresh in the top bar and the text list puts it beside "Updated 10:42 AM". This plan shows both on Home, so say if you want only one.
8. **Icon source:** is there a larger or vector version of the mark for the 512 px icon?
