import Link from "next/link";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup, ButtonGroupText } from "@/components/ui/button-group";

export function MonthSwitcher({
  label,
  previousHref,
}: {
  label: string;
  previousHref: string;
}) {
  return (
    <ButtonGroup aria-label="Month">
      <Button
        variant="outline"
        size="icon-lg"
        className="size-11"
        nativeButton={false}
        render={<Link href={previousHref} aria-label="Previous month" />}
      >
        <IconChevronLeft />
      </Button>
      <ButtonGroupText aria-live="polite" className="justify-center md:min-w-36">
        {label}
      </ButtonGroupText>
      {/* No future months, so next is off on the current month */}
      <Button
        variant="outline"
        size="icon-lg"
        className="size-11"
        disabled
        aria-label="Next month"
      >
        <IconChevronRight />
      </Button>
    </ButtonGroup>
  );
}
