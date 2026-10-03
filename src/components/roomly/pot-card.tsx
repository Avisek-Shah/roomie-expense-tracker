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
import type { PotView } from "@/lib/dashboard/views";
import { cn } from "@/lib/utils";

export function PotCard({ pot }: { pot: PotView }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{pot.title}</CardTitle>
        <CardAction>
          <Badge variant={pot.over ? "destructive" : pot.current ? "success" : "secondary"}>
            {pot.over ? <IconAlertTriangle data-icon="inline-start" /> : <IconCheck data-icon="inline-start" />}
            {pot.status}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className={cn("text-3xl font-semibold tabular-nums", pot.over ? "text-destructive" : "text-success")}>
          {pot.headline}
        </p>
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
