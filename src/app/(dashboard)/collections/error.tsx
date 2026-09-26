"use client";

import { ErrorState } from "@/components/roomly/error-state";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

export default function CollectionsError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <>
      <PageHeader title="Collections" />
      <PageBody>
        <ErrorState
          description="Your data is safe. This month's collections just didn't load."
          retry={retry}
        />
      </PageBody>
    </>
  );
}
