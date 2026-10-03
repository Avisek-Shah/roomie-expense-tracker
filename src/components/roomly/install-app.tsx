"use client";

import { useState } from "react";
import {
  IconAppWindow,
  IconDeviceDesktopDown,
  IconDeviceMobileDown,
  IconDotsVertical,
  IconShare2,
  IconSquarePlus,
  type Icon,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Item,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  promptInstall,
  useInstallApp,
  type InstallPlatform,
} from "@/hooks/use-install-app";

const installSteps: Record<InstallPlatform, { icon: Icon; text: string }[]> = {
  ios: [
    { icon: IconShare2, text: "Tap the Share button in your browser" },
    { icon: IconSquarePlus, text: "Choose Add to Home Screen, then tap Add" },
  ],
  android: [
    { icon: IconDotsVertical, text: "Open your browser menu" },
    { icon: IconDeviceMobileDown, text: "Tap Install app or Add to Home screen" },
  ],
  desktop: [
    {
      icon: IconDeviceDesktopDown,
      text: "In Chrome or Edge, click the install icon in the address bar",
    },
    { icon: IconAppWindow, text: "In Safari, choose File, then Add to Dock" },
  ],
};

function InstallSteps({
  open,
  onOpenChange,
  platform,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: InstallPlatform;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Install Roomly</DialogTitle>
          <DialogDescription>
            Open Roomly like an app, straight from your{" "}
            {platform === "desktop" ? "desktop" : "home screen"}.
          </DialogDescription>
        </DialogHeader>
        <ItemGroup className="gap-2">
          {installSteps[platform].map(({ icon: StepIcon, text }) => (
            <Item key={text} role="listitem" variant="muted">
              <ItemMedia variant="icon">
                <StepIcon />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{text}</ItemTitle>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}

function InstallApp({
  trigger,
}: {
  trigger: (install: () => void) => React.ReactNode;
}) {
  const { canInstall, canPrompt, platform } = useInstallApp();
  const [stepsOpen, setStepsOpen] = useState(false);

  if (!canInstall) return null;

  // Only Chrome and Edge offer a native prompt; others need manual steps
  function install() {
    if (canPrompt) void promptInstall();
    else setStepsOpen(true);
  }

  return (
    <>
      {trigger(install)}
      <InstallSteps
        open={stepsOpen}
        onOpenChange={setStepsOpen}
        platform={platform}
      />
    </>
  );
}

export function SidebarInstallApp() {
  return (
    <InstallApp
      trigger={(install) => (
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton className="h-11" onClick={install}>
              <IconDeviceDesktopDown />
              <span>Install app</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      )}
    />
  );
}

export function HeaderInstallApp() {
  return (
    <InstallApp
      trigger={(install) => (
        <Button
          variant="outline"
          size="icon-lg"
          className="size-11 md:hidden"
          aria-label="Install app"
          onClick={install}
        >
          <IconDeviceMobileDown />
        </Button>
      )}
    />
  );
}
