import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton } from "@/components/roomly/list-skeleton";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

export default function ExpensesLoading() {
  return (
    <>
      <PageHeader title="Expenses" action={<Skeleton className="h-11 w-52" />} />
      <PageBody>
        <p role="status" className="sr-only">
          Loading expenses…
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-15 rounded-lg" />
          ))}
        </div>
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
