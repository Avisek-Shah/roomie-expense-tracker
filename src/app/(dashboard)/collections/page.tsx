import type { Metadata } from "next";
import { Fragment } from "react";
import {
  IconAlertTriangle,
  IconCheck,
  IconWallet,
} from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import { BotCommand } from "@/components/roomly/bot-command";
import { MonthSwitcher } from "@/components/roomly/month-switcher";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";
import { PaymentItems } from "@/components/roomly/payment-items";
import { StatusBadge } from "@/components/roomly/status-badge";
import {
  collections,
  earlierOutstanding,
  month,
  payments,
  type Collection,
} from "@/lib/mock-data";

export const metadata: Metadata = { title: "Collections" };

export default function CollectionsPage() {
  return (
    <>
      <PageHeader
        title="Collections"
        action={
          <MonthSwitcher label={month.label} previousHref={month.previousHref} />
        }
      />
      <PageBody>
        {earlierOutstanding && (
          <Alert variant="warning">
            <IconAlertTriangle />
            <AlertTitle>Outstanding from earlier months</AlertTitle>
            <AlertDescription>{earlierOutstanding}</AlertDescription>
          </Alert>
        )}
        {collections.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <IconWallet />
              </EmptyMedia>
              <EmptyTitle>No collections in September</EmptyTitle>
              <EmptyDescription>
                Create one in the group:{" "}
                <BotCommand>/collect grocery 1500</BotCommand>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid items-start gap-3 md:grid-cols-2 md:gap-4">
            {collections.map((collection) => (
              <CollectionCard key={collection.id} collection={collection} />
            ))}
          </div>
        )}
        {payments.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Payments</CardTitle>
              <CardDescription>Newest first</CardDescription>
            </CardHeader>
            <CardContent>
              <PaymentItems payments={payments} />
            </CardContent>
          </Card>
        )}
        <p className="text-sm text-muted-foreground">
          Only roommates who have posted in the group show up here.
        </p>
      </PageBody>
    </>
  );
}

function CollectionCard({ collection }: { collection: Collection }) {
  const allPaid = collection.paidCount === collection.memberCount;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{collection.name}</CardTitle>
        <CardDescription>{collection.each}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Progress value={collection.paidCount} max={collection.memberCount}>
          <ProgressLabel className="flex items-center gap-1">
            {allPaid && <IconCheck className="size-4 text-success" />}
            {collection.paidCount} of {collection.memberCount} paid
          </ProgressLabel>
        </Progress>
        <ItemGroup className="gap-0">
          {collection.members.map((member, index) => (
            <Fragment key={member.name}>
              {index > 0 && <ItemSeparator className="my-0" />}
              <Item role="listitem" className="px-0">
                <ItemMedia>
                  <Avatar>
                    <AvatarFallback className="bg-secondary text-secondary-foreground">
                      {member.initials}
                    </AvatarFallback>
                  </Avatar>
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{member.name}</ItemTitle>
                  <ItemDescription>{member.note}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <StatusBadge status={member.status} />
                </ItemActions>
              </Item>
            </Fragment>
          ))}
        </ItemGroup>
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        <p>
          Collected{" "}
          <span className="font-medium text-foreground tabular-nums">
            {collection.collected}
          </span>{" "}
          of <span className="tabular-nums">{collection.target}</span>
        </p>
      </CardFooter>
    </Card>
  );
}
