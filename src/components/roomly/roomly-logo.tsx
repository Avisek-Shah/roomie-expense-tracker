import Image from "next/image";
import { cn } from "@/lib/utils";

export function RoomlyLogo({
  size = 28,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src="/roomly-mark.png"
      alt=""
      width={size}
      height={size}
      preload
      className={cn("shrink-0", className)}
    />
  );
}
