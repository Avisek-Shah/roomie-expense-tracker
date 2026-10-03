"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Coming back to the app should never show hours-old numbers
export function AutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === "visible") router.refresh();
    }
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, [router]);

  return null;
}
