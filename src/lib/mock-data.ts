import {
  IconFlame,
  IconShoppingBag,
  type TablerIcon,
} from "@tabler/icons-react";

// Design-only sample data, pre-formatted so no money or date logic runs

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
