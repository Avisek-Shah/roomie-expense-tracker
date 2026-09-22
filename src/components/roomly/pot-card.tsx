import { IconAlertTriangle, IconCheck } from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { BotCommand } from "@/components/roomly/bot-command";
import type { Pot } from "@/lib/mock-data";

export function PotCard({ pot }: { pot: Pot }) {
  const over = pot.overBudget;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pot left</CardTitle>
        <CardAction>
          {over ? (
            <Badge variant="destructive">
              <IconAlertTriangle data-icon="inline-start" />
              Over budget
            </Badge>
          ) : (
            <Badge variant="success">
              <IconCheck data-icon="inline-start" />
              Left
            </Badge>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {over ? (
          <p className="text-3xl font-semibold text-destructive tabular-nums">
            Over by {over.overBy}
          </p>
        ) : (
          <p className="text-3xl font-semibold text-success tabular-nums">
            {pot.left}
          </p>
        )}
        <Separator />
        <dl className="flex flex-col gap-2 text-sm">
          <PotLine label="Opening" value={pot.opening} />
          <PotLine label="+ Paid in" value={pot.paidIn} />
          <PotLine label="− Spent" value={pot.spent} />
        </dl>
      </CardContent>
    </Card>
  );
}

function PotLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

export function OverBudgetAlert({
  each,
  command,
}: {
  each: string;
  command: string;
}) {
  return (
    <Alert variant="destructive">
      <IconAlertTriangle />
      <AlertTitle>Collect {each} each</AlertTitle>
      <AlertDescription>
        <p>
          Send in the group: <BotCommand>{command}</BotCommand>
        </p>
      </AlertDescription>
    </Alert>
  );
}
