"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconCalendar } from "@tabler/icons-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Separator } from "@/components/ui/separator";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDayRange, rangePresets, type DayRange } from "@/lib/day-ranges";
import { expensesHref, type ExpensesQuery } from "./expenses-href";

// The calendar works in browser dates, but ranges are plain calendar days
function toDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

function toDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function DateRangePicker({
  today,
  ...query
}: ExpensesQuery & { today: string }) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  const current = { from: query.from, to: query.to };

  function onOpenChange(next: boolean) {
    if (next) setDraft({ from: toDate(current.from), to: toDate(current.to) });
    setOpen(next);
  }

  function apply(range: DayRange) {
    router.push(expensesHref({ ...query, ...range }));
    setOpen(false);
  }

  const picked = draft?.from && draft.to ? { from: toDay(draft.from), to: toDay(draft.to) } : null;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={<Button variant="outline" className="h-11 px-3" />}
        aria-label={`Date range: ${formatDayRange(current)}`}
      >
        <IconCalendar data-icon="inline-start" />
        {formatDayRange(current)}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto max-w-[calc(100vw-2rem)] p-0">
        <div className="flex flex-col md:flex-row">
          <div className="flex flex-wrap gap-1 p-2 md:w-36 md:flex-col">
            {rangePresets(today).map((preset) => (
              <Button
                key={preset.label}
                variant="ghost"
                size="sm"
                className="md:justify-start"
                onClick={() => apply(preset)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <Separator orientation={isMobile ? "horizontal" : "vertical"} />
          <Calendar
            className="max-md:[--cell-size:--spacing(10)]"
            mode="range"
            selected={draft}
            onSelect={setDraft}
            resetOnSelect
            // Side-by-side months would show the same outside days twice
            showOutsideDays={false}
            numberOfMonths={isMobile ? 1 : 2}
            defaultMonth={toDate(isMobile ? current.to : current.from)}
            endMonth={toDate(today)}
            disabled={{ after: toDate(today) }}
          />
        </div>
        <Separator />
        <div className="flex items-center justify-between gap-2 p-2">
          <span className="text-sm text-muted-foreground">
            {picked ? formatDayRange(picked) : draft?.from ? "Pick an end day" : "Pick a start day"}
          </span>
          <Button size="sm" disabled={!picked} onClick={() => picked && apply(picked)}>
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}





