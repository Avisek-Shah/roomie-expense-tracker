"use client";

import { ErrorState } from "@/components/roomly/error-state";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

export default function DashboardError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <>
      <PageHeader title="Something went wrong" />
      <PageBody>
        <ErrorState
          description="Your data is safe, this just didn't load."
          retry={retry}
        />
      </PageBody>
    </>
  );
}
