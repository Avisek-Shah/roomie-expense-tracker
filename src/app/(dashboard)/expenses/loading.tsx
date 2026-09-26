import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton } from "@/components/roomly/list-skeleton";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

export default function ExpensesLoading() {
  return (
    <>
      <PageHeader title="Expenses" action={<Skeleton className="h-11 w-44" />} />
      <PageBody>
        <p role="status" className="sr-only">
          Loading expenses…
        </p>
        <Skeleton className="h-4 w-48" />
        <Card>
          <CardContent>
            <ListSkeleton rows={8} />
          </CardContent>
        </Card>
      </PageBody>
    </>
  );
}
