import {
  IconCheck,
  IconExclamationMark,
  IconMinus,
  IconPlus,
} from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import type { ShareStatus } from "@/lib/dashboard/standings";

const statuses = {
  paid: { label: "Paid", icon: IconCheck, variant: "success" },
  partial: { label: "Partial", icon: IconExclamationMark, variant: "warning" },
  owes: { label: "Owes", icon: IconMinus, variant: "destructive" },
  extra: { label: "Extra", icon: IconPlus, variant: "success" },
} as const;

export function StatusBadge({ status }: { status: ShareStatus }) {
  const { label, icon: Icon, variant } = statuses[status];
  return (
    <Badge variant={variant}>
      <Icon data-icon="inline-start" />
      {label}
    </Badge>
  );
}
