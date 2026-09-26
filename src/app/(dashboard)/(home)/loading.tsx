import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton } from "@/components/roomly/list-skeleton";
import { PageBody, PageHeader } from "@/components/roomly/page-shell";

// Lives in (home) so this skeleton never shows on sibling routes
export default function HomeLoading() {
  return (
    <>
      <PageHeader title="Home" action={<Skeleton className="h-11 w-32" />} />
      <PageBody>
        <p role="status" className="sr-only">
          Loading home…
        </p>
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          <div className="flex flex-col gap-3 md:gap-4">
            <Card>
              <CardHeader>
                <Skeleton className="h-5 w-28" />
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <Skeleton className="h-9 w-48" />
                <Skeleton className="h-px w-full" />
                <ListSkeleton rows={3} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <Skeleton className="h-5 w-24" />
              </CardHeader>
              <CardContent>
                <ListSkeleton rows={3} />
              </CardContent>
            </Card>
          </div>
          <div className="flex flex-col gap-3 md:gap-4">
            {[0, 1].map((card) => (
              <Card key={card}>
                <CardHeader>
                  <Skeleton className="h-5 w-32" />
                </CardHeader>
                <CardContent>
                  <ListSkeleton rows={5} />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </PageBody>
    </>
  );
}
