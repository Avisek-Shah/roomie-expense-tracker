import { IconFlame, IconPackage, IconShoppingBag } from "@tabler/icons-react";

// Items are free text from /new, so unknown ones get a box
export function SupplyIcon({ item, className }: { item: string; className?: string }) {
  if (item === "gas") return <IconFlame className={className} />;
  if (item === "rice") return <IconShoppingBag className={className} />;
  return <IconPackage className={className} />;
}
