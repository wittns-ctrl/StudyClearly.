import { PageBand } from "@/components/page-band";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex w-full flex-1 flex-col">
      <PageBand className="pt-8 pb-32 sm:pb-36">
        <p className="text-center text-lg font-medium text-balance">
          Study answers that fit <span className="text-brand">how you learn</span>
        </p>
      </PageBand>
      <Card className="relative mx-4 -mt-24 mb-10 sm:mx-auto sm:w-full sm:max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl font-semibold tracking-tight">
            <h1>{title}</h1>
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">{children}</CardContent>
      </Card>
    </main>
  );
}
