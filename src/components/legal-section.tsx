/** One part of the Privacy, Terms and Refunds pages. Children are list items. */
export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{title}</h2>
      <ul className="list-disc space-y-1 pl-6">{children}</ul>
    </section>
  );
}
