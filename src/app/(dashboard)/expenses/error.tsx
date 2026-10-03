"use client";

import { ErrorState } from "@/components/roomly/error-state";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

export default function ExpensesError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <>
      <PageHeader title="Expenses" />
      <PageBody>
        <ErrorState
          description="Your data is safe. This month's expenses just didn't load."
          retry={retry}
        />
      </PageBody>
    </>
  );
}
