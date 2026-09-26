import { cn } from "@/lib/utils";
import { HeaderInstallApp } from "@/components/roomly/install-app";
import { RoomlyLogo } from "@/components/roomly/roomly-logo";

export function PageHeader({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-10 flex min-h-14 items-center gap-2 border-b bg-card px-4 pt-[env(safe-area-inset-top)] md:static md:mx-auto md:min-h-17 md:w-full md:max-w-[1000px] md:border-0 md:bg-transparent md:px-6 md:pt-6">
      <RoomlyLogo className="md:hidden" />
      {/* Small phones need the room for the month switcher */}
      <span className="text-lg font-semibold max-[379px]:sr-only md:hidden">
        Roomly
      </span>
      <h1 className="sr-only md:not-sr-only md:text-xl md:font-semibold">
        {title}
      </h1>
      <div className="ml-auto flex items-center gap-2">
        <HeaderInstallApp />
        {action}
      </div>
    </header>
  );
}

export function PageBody({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1000px] flex-col gap-3 p-4 md:gap-4 md:p-6",
        className
      )}
    >
      {children}
    </div>
  );
}
