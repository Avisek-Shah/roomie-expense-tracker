import type { Metadata } from "next";
import { IconChevronDown, IconHourglass, IconPackage } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { BotCommand } from "@/components/roomly/bot-command";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";
import { SupplyIcon } from "@/components/roomly/supply-icon";
import { dashboardSource } from "@/lib/dashboard/source";
import { supplyViews, type SupplyView } from "@/lib/dashboard/views";

export const metadata: Metadata = { title: "Supplies" };

export default async function SuppliesPage({
  searchParams,
}: PageProps<"/supplies">) {
  const { preview } = await searchParams;
  const now = new Date();
  const source = await dashboardSource(preview, now);
  const supplies = supplyViews(await source.swaps(), now);

  return (
    <>
      <PageHeader title="Supplies" />
      <PageBody>
        {supplies.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconPackage />
              </EmptyMedia>
              <EmptyTitle>Nothing tracked yet</EmptyTitle>
              <EmptyDescription>
                Send <BotCommand>/new gas</BotCommand> when a fresh cylinder
                goes into use.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid items-start gap-3 md:grid-cols-2 md:gap-4">
            {supplies.map((supply) => (
              <SupplyCard key={supply.id} supply={supply} />
            ))}
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          Days count from one start to the next.
        </p>
      </PageBody>
    </>
  );
}

function SupplyCard({ supply }: { supply: SupplyView }) {
  const [last] = supply.history;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SupplyIcon item={supply.item} className="size-5 text-primary" />
          {supply.name}
        </CardTitle>
        <CardDescription>
          In use since {supply.since} · day {supply.day}
        </CardDescription>
        <CardAction>
          <Badge variant="secondary">Day {supply.day}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        {last ? (
          <p className="text-sm">
            Last one lasted <span className="font-medium">{last.days}</span>{" "}
            <span className="text-muted-foreground">({last.range})</span>
          </p>
        ) : (
          <Item variant="muted">
            <ItemMedia variant="icon">
              <IconHourglass />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>First one tracked</ItemTitle>
              <ItemDescription>
                Send <BotCommand>/new {supply.item}</BotCommand>{" "}
                when the next one starts.
              </ItemDescription>
            </ItemContent>
          </Item>
        )}
      </CardContent>
      {last && (
        <CardFooter>
          <Collapsible className="flex w-full flex-col gap-2">
            <CollapsibleTrigger
              render={<Button variant="ghost" size="sm" className="self-start" />}
            >
              Show all
              <IconChevronDown
                data-icon="inline-end"
                className="transition-transform group-data-panel-open/button:rotate-180"
              />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ItemGroup className="gap-0">
                {supply.history.map((run) => (
                  <Item key={run.id} role="listitem" size="xs" className="px-0">
                    <ItemContent>
                      <ItemTitle className="font-normal">{run.range}</ItemTitle>
                    </ItemContent>
                    <ItemActions className="text-sm font-medium tabular-nums">
                      {run.days}
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            </CollapsibleContent>
          </Collapsible>
        </CardFooter>
      )}
    </Card>
  );
}
