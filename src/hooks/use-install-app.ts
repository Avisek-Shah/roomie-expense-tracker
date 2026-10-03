import { useSyncExternalStore } from "react";

type InstallPromptEvent = Event & { prompt: () => Promise<void> };

export type InstallPlatform = "ios" | "android" | "desktop";

type InstallState = {
  canInstall: boolean;
  canPrompt: boolean;
  platform: InstallPlatform;
};

const serverState: InstallState = {
  canInstall: false,
  canPrompt: false,
  platform: "desktop",
};

let promptEvent: InstallPromptEvent | null = null;
let installed = false;
let snapshot: InstallState | null = null;
const listeners = new Set<() => void>();

function notify() {
  snapshot = null;
  listeners.forEach((listener) => listener());
}

// Listen on load, because the browser can fire this before React mounts
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    installed = true;
    notify();
  });
}

function isStandalone() {
  // iOS Safari does not support display-mode, only this old flag
  const iosStandalone = (navigator as Navigator & { standalone?: boolean })
    .standalone;
  return (
    iosStandalone === true ||
    window.matchMedia("(display-mode: standalone)").matches
  );
}

function detectPlatform(): InstallPlatform {
  const ua = navigator.userAgent;
  // iPadOS reports a Mac user agent, so touch support gives it away
  const isIPad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || isIPad) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

function getSnapshot() {
  snapshot ??= {
    canInstall: !installed && !isStandalone(),
    canPrompt: promptEvent !== null,
    platform: detectPlatform(),
  };
  return snapshot;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function promptInstall() {
  const event = promptEvent;
  if (!event) return;
  // Each prompt event works only once
  promptEvent = null;
  notify();
  await event.prompt();
}

export function useInstallApp() {
  return useSyncExternalStore(subscribe, getSnapshot, () => serverState);
}
