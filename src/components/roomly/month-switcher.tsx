import type { ReactNode } from "react";
import Link from "next/link";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup, ButtonGroupText } from "@/components/ui/button-group";
import { monthName, monthNav } from "@/lib/months";

function monthHref(month: string, preview: string | string[] | undefined) {
  const params = new URLSearchParams({ month });
  if (typeof preview === "string") params.set("preview", preview);
  return `?${params}`;
}

export function MonthSwitcher({
  month,
  now,
  floor,
  preview,
}: {
  month: string;
  now: Date;
  floor: string | null;
  preview?: string | string[];
}) {
  const { previous, next } = monthNav(month, now, floor);

  return (
    <ButtonGroup aria-label="Month">
      <StepButton href={previous && monthHref(previous, preview)} label="Previous month">
        <IconChevronLeft />
      </StepButton>
      <ButtonGroupText aria-live="polite" className="justify-center md:min-w-36">
        {monthName(month)}
      </ButtonGroupText>
      <StepButton href={next && monthHref(next, preview)} label="Next month">
        <IconChevronRight />
      </StepButton>
    </ButtonGroup>
  );
}

// No future months, and none before the first collection
function StepButton({ href, label, children }: { href: string | null; label: string; children: ReactNode }) {
  if (!href) {
    return (
      <Button variant="outline" size="icon-lg" className="size-11" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button
      variant="outline"
      size="icon-lg"
      className="size-11"
      nativeButton={false}
      render={<Link href={href} aria-label={label} />}
    >
      {children}
    </Button>
  );
}
