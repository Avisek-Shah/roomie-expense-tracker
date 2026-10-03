import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/roomly/app-sidebar";
import { AutoRefresh } from "@/components/roomly/auto-refresh";
import { BottomNav } from "@/components/roomly/bottom-nav";

export default function DashboardLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <SidebarProvider style={{ "--sidebar-width": "15rem" } as React.CSSProperties}>
      <Button
        variant="outline"
        nativeButton={false}
        render={<a href="#content" />}
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50"
      >
        Skip to content
      </Button>
      <AppSidebar />
      {/* Bottom padding keeps the last card above the fixed tab bar */}
      <SidebarInset
        id="content"
        className="pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0"
      >
        {children}
      </SidebarInset>
      <BottomNav />
      <AutoRefresh />
    </SidebarProvider>
  );
}
