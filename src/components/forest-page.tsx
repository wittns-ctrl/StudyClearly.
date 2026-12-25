import { ForestScene } from "@/components/scenery/forest-scene";
import { WindButton } from "@/components/scenery/wind-button";

/** A page with one card, standing in the forest of the home page. */
export function ForestPage({
  heading,
  children,
}: {
  heading: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="relative isolate flex w-full flex-1 flex-col px-4 pt-6 pb-24 sm:pt-10">
      <ForestScene
        sizes="(min-width: 640px) 100vw, 240vw"
        className="top-auto filter-(--scenery-filter) h-full max-h-[60rem] mask-t-from-75% mask-b-from-85%"
      />
      <p className="text-center text-2xl font-medium tracking-tight text-balance sm:text-3xl">
        {heading}
      </p>
      <div className="mx-auto mt-6 w-full max-w-lg sm:mt-8">{children}</div>
      <div className="absolute right-4 bottom-4 sm:right-6">
        <WindButton />
      </div>
    </main>
  );
}
