"use client";

import { ErrorState } from "@/components/roomly/error-state";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

export default function HomeError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <>
      <PageHeader title="Home" />
      <PageBody>
        <ErrorState
          description="Your data is safe. The pot and latest activity just didn't load."
          retry={retry}
        />
      </PageBody>
    </>
  );
}
