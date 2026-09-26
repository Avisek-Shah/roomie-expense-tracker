"use client";

import { ErrorState } from "@/components/roomly/error-state";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

export default function SuppliesError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <>
      <PageHeader title="Supplies" />
      <PageBody>
        <ErrorState
          description="Your data is safe. Supplies just didn't load."
          retry={retry}
        />
      </PageBody>
    </>
  );
}
