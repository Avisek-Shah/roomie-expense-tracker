import {
  IconHome,
  IconPackage,
  IconReceipt,
  IconWallet,
} from "@tabler/icons-react";

export const navItems = [
  { href: "/", label: "Home", icon: IconHome },
  { href: "/expenses", label: "Expenses", icon: IconReceipt },
  { href: "/collections", label: "Collections", icon: IconWallet },
  { href: "/supplies", label: "Supplies", icon: IconPackage },
];

export function isActivePath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}
