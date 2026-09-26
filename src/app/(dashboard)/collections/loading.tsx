import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton } from "@/components/roomly/list-skeleton";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

export default function CollectionsLoading() {
  return (
    <>
      <PageHeader title="Collections" action={<Skeleton className="h-11 w-44" />} />
      <PageBody>
        <p role="status" className="sr-only">
          Loading collections…
        </p>
        <div className="grid items-start gap-3 md:grid-cols-2 md:gap-4">
          {[0, 1].map((card) => (
            <Card key={card}>
              <CardHeader>
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-4 w-36" />
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Skeleton className="h-2 w-full" />
                <ListSkeleton rows={4} />
              </CardContent>
            </Card>
          ))}
        </div>
      </PageBody>
    </>
  );
}
