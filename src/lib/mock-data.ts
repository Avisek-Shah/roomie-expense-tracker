import {
  IconFlame,
  IconShoppingBag,
  type TablerIcon,
} from "@tabler/icons-react";

// Design-only sample data, pre-formatted so no money or date logic runs

export type Expense = {
  id: string;
  what: string;
  who: string;
  at: string;
  time: string;
  amount: string;
};

export type ExpenseDay = {
  label: string;
  expenses: Expense[];
};

export type Payment = {
  id: string;
  who: string;
  collection: string;
  when: string;
  amount: string;
};

export type Owed = {
  id: string;
  name: string;
  initials: string;
  label: string;
  amount: string;
};

export type ContributionStatus = "paid" | "partial" | "owes" | "extra";

export type Member = {
  name: string;
  initials: string;
  status: ContributionStatus;
  note: string;
};

export type Collection = {
  id: string;
  name: string;
  each: string;
  paidCount: number;
  memberCount: number;
  collected: string;
  target: string;
  members: Member[];
};

export type SupplyRun = {
  id: string;
  range: string;
  days: string;
};

export type Supply = {
  id: string;
  name: string;
  icon: TablerIcon;
  since: string;
  day: number;
  lastLasted: string;
  lastRange: string;
  history: SupplyRun[];
};

export const month = {
  label: "September 2026",
  previousHref: "?month=2026-08",
};

export type Pot = {
  opening: string;
  paidIn: string;
  spent: string;
  left: string;
  // Set when spending is higher than the money paid in
  overBudget: { overBy: string; each: string; command: string } | null;
};

export const pot: Pot = {
  opening: "Rs 1,000.00",
  paidIn: "Rs 24,700.00",
  spent: "Rs 22,460.00",
  left: "Rs 3,240.00",
  overBudget: null,
};

// Swap into the Home page to preview the over-budget design
export const potOverBudget: Pot = {
  opening: "Rs 1,000.00",
  paidIn: "Rs 20,000.00",
  spent: "Rs 22,800.00",
  left: "Rs 0.00",
  overBudget: {
    overBy: "Rs 1,800.00",
    each: "Rs 450.00",
    command: "/collect extra 450",
  },
};

export const updatedAt = "10:42 AM";

export const stillOwed: Owed[] = [
  { id: "o1", name: "Mina", initials: "M", label: "Grocery · September", amount: "Rs 2,000.00" },
  { id: "o2", name: "Ram", initials: "R", label: "Wifi · September", amount: "Rs 1,500.00" },
  { id: "o3", name: "Ram", initials: "R", label: "Wifi · August", amount: "Rs 269.50" },
];

export const expenseDays: ExpenseDay[] = [
  {
    label: "Today",
    expenses: [
      { id: "e1", what: "milk", who: "Ram", at: "Today 8:10 AM", time: "8:10 AM", amount: "Rs 200.00" },
      { id: "e2", what: "vegetables for the week", who: "Sita", at: "Today 7:32 AM", time: "7:32 AM", amount: "Rs 450.00" },
    ],
  },
  {
    label: "Yesterday",
    expenses: [
      { id: "e3", what: "rice 25 kg", who: "Jay", at: "Yesterday 6:42 PM", time: "6:42 PM", amount: "Rs 2,150.00" },
      { id: "e4", what: "eggs (30)", who: "Jay", at: "Yesterday 6:42 PM", time: "6:42 PM", amount: "Rs 540.00" },
      { id: "e5", what: "चिया पत्ती", who: "Mina", at: "Yesterday 11:05 AM", time: "11:05 AM", amount: "Rs 240.00" },
    ],
  },
  {
    label: "Sun 20 Sep",
    expenses: [
      { id: "e6", what: "gas refill", who: "Sita", at: "Sun 20 Sep, 9:15 AM", time: "9:15 AM", amount: "Rs 1,950.00" },
      { id: "e7", what: "toilet paper, dish soap and sponges", who: "Mina", at: "Sun 20 Sep, 8:02 AM", time: "8:02 AM", amount: "Rs 320.00" },
      { id: "e8", what: "momo masala", who: "Ram", at: "Sun 20 Sep, 7:48 AM", time: "7:48 AM", amount: "Rs 85.00" },
    ],
  },
];

export const latestExpenses: Expense[] = expenseDays
  .flatMap((day) => day.expenses)
  .slice(0, 5);

export const expenseSummary = {
  spent: "Rs 22,460.00",
  count: "87 items",
};

export const payments: Payment[] = [
  { id: "p1", who: "Jay", collection: "Wifi", when: "Today 9:02 AM", amount: "Rs 1,700.00" },
  { id: "p2", who: "Sita", collection: "Grocery", when: "Yesterday 7:15 PM", amount: "Rs 5,000.00" },
  { id: "p3", who: "Mina", collection: "Grocery", when: "Sat 19 Sep, 6:30 PM", amount: "Rs 3,000.00" },
  { id: "p4", who: "Ram", collection: "Grocery", when: "Fri 18 Sep, 8:45 PM", amount: "Rs 5,000.00" },
  { id: "p5", who: "Sita", collection: "Wifi", when: "Thu 17 Sep, 7:12 PM", amount: "Rs 1,500.00" },
  { id: "p6", who: "Mina", collection: "Wifi", when: "Wed 16 Sep, 9:40 PM", amount: "Rs 1,500.00" },
];

export const collections: Collection[] = [
  {
    id: "c1",
    name: "Grocery",
    each: "Rs 5,000.00 each",
    paidCount: 3,
    memberCount: 4,
    collected: "Rs 18,000.00",
    target: "Rs 20,000.00",
    members: [
      { name: "Ram", initials: "R", status: "paid", note: "Paid 18 Sep" },
      { name: "Sita", initials: "S", status: "paid", note: "Paid 21 Sep" },
      { name: "Mina", initials: "M", status: "partial", note: "Rs 3,000.00 of Rs 5,000.00 · last paid 19 Sep" },
      { name: "Jay", initials: "J", status: "paid", note: "Paid 12 Sep" },
    ],
  },
  {
    id: "c2",
    name: "Wifi",
    each: "Rs 1,500.00 each",
    paidCount: 3,
    memberCount: 4,
    collected: "Rs 4,700.00",
    target: "Rs 6,000.00",
    members: [
      { name: "Ram", initials: "R", status: "owes", note: "Owes Rs 1,500.00" },
      { name: "Sita", initials: "S", status: "paid", note: "Paid 17 Sep" },
      { name: "Mina", initials: "M", status: "paid", note: "Paid 16 Sep" },
      { name: "Jay", initials: "J", status: "extra", note: "Rs 200.00 extra · last paid 22 Sep" },
    ],
  },
  {
    id: "c3",
    name: "Gas",
    each: "Rs 500.00 each",
    paidCount: 4,
    memberCount: 4,
    collected: "Rs 2,000.00",
    target: "Rs 2,000.00",
    members: [
      { name: "Ram", initials: "R", status: "paid", note: "Paid 10 Sep" },
      { name: "Sita", initials: "S", status: "paid", note: "Paid 10 Sep" },
      { name: "Mina", initials: "M", status: "paid", note: "Paid 11 Sep" },
      { name: "Jay", initials: "J", status: "paid", note: "Paid 10 Sep" },
    ],
  },
];

export const earlierOutstanding: string | null =
  "Ram still owes Rs 269.50 for Wifi (August).";

// Set to a message to preview the wrong-password design
export const loginError: string | null = null;

export const supplies: Supply[] = [
  {
    id: "s1",
    name: "Gas",
    icon: IconFlame,
    since: "10 Sep",
    day: 12,
    lastLasted: "38 days",
    lastRange: "3 Aug → 10 Sep",
    history: [
      { id: "g1", range: "3 Aug → 10 Sep", days: "38 days" },
      { id: "g2", range: "22 Jun → 3 Aug", days: "42 days" },
      { id: "g3", range: "15 May → 22 Jun", days: "38 days" },
    ],
  },
  {
    id: "s2",
    name: "Rice",
    icon: IconShoppingBag,
    since: "5 Sep",
    day: 17,
    lastLasted: "29 days",
    lastRange: "7 Aug → 5 Sep",
    history: [
      { id: "r1", range: "7 Aug → 5 Sep", days: "29 days" },
      { id: "r2", range: "6 Jul → 7 Aug", days: "32 days" },
    ],
  },
];
