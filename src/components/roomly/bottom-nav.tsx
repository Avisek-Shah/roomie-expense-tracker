"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { isActivePath, navItems } from "@/components/roomly/nav-items";

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = isActivePath(pathname, href);
        return (
          <Button
            key={href}
            variant={active ? "secondary" : "ghost"}
            nativeButton={false}
            render={
              <Link href={href} aria-current={active ? "page" : undefined} />
            }
            className="h-16 flex-col gap-1 rounded-none text-xs"
          >
            <Icon className="size-6" />
            {label}
          </Button>
        );
      })}
    </nav>
  );
}
