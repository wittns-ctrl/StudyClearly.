import { Em } from "@/components/accents";
import { ForestPage } from "@/components/forest-page";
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
    <ForestPage
      heading={
        <>
          Study answers that fit <Em>how you learn</Em>
        </>
      }
    >
      <Card className="[--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(9)]">
        <CardHeader>
          <CardTitle className="text-2xl font-medium sm:text-3xl tracking-tight">
            <h1>{title}</h1>
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-col gap-5 sm:gap-6">{children}</CardContent>
      </Card>
    </ForestPage>
  );
}
