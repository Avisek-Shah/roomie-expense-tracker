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
  preview,
}: {
  month: string;
  now: Date;
  preview?: string | string[];
}) {
  const { previous, next } = monthNav(month, now);

  return (
    <ButtonGroup aria-label="Month">
      <Button
        variant="outline"
        size="icon-lg"
        className="size-11"
        nativeButton={false}
        render={<Link href={monthHref(previous, preview)} aria-label="Previous month" />}
      >
        <IconChevronLeft />
      </Button>
      <ButtonGroupText aria-live="polite" className="justify-center md:min-w-36">
        {monthName(month)}
      </ButtonGroupText>
      {next ? (
        <Button
          variant="outline"
          size="icon-lg"
          className="size-11"
          nativeButton={false}
          render={<Link href={monthHref(next, preview)} aria-label="Next month" />}
        >
          <IconChevronRight />
        </Button>
      ) : (
        // No future months, so next is off on the current month
        <Button
          variant="outline"
          size="icon-lg"
          className="size-11"
          disabled
          aria-label="Next month"
        >
          <IconChevronRight />
        </Button>
      )}
    </ButtonGroup>
  );
}
