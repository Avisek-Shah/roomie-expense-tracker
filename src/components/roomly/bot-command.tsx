import { Badge } from "@/components/ui/badge";

export function BotCommand({ children }: { children: React.ReactNode }) {
  return (
    <Badge variant="outline" render={<code />} className="font-mono">
      {children}
    </Badge>
  );
}
