"use client";

/** Goes to the question box on this page and puts the cursor in it. */
export function AskLink({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href="#ask"
      className={className}
      onClick={(event) => {
        const box = document.querySelector<HTMLElement>("#ask textarea");
        if (!box) return;
        // Following the link itself would take the cursor out of the box again.
        event.preventDefault();
        box.scrollIntoView({ block: "center" });
        box.focus({ preventScroll: true });
      }}
    >
      {children}
    </a>
  );
}
