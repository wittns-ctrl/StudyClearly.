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
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-medium tracking-tight">
            <h1>{title}</h1>
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">{children}</CardContent>
      </Card>
    </ForestPage>
  );
}
