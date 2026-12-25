const COPIED = [
  "font",
  "letterSpacing",
  "padding",
  "border",
  "boxSizing",
  "lineHeight",
] as const satisfies (keyof CSSStyleDeclaration)[];

/**
 * Scrolls the page to a place in a tall text field, which browsers do not do by themselves. A
 * hidden copy of the text up to there tells how far down it is.
 */
export function scrollToText(field: HTMLTextAreaElement, index: number) {
  const copy = document.createElement("div");
  const look = getComputedStyle(field);
  for (const name of COPIED) copy.style[name] = look[name];
  Object.assign(copy.style, {
    position: "absolute",
    visibility: "hidden",
    width: `${field.offsetWidth}px`,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  });
  copy.textContent = `${field.value.slice(0, index)}.`;
  document.body.append(copy);
  const depth = copy.offsetHeight;
  copy.remove();
  const top = field.getBoundingClientRect().top + window.scrollY + depth;
  window.scrollTo({ top: Math.max(0, top - window.innerHeight / 3) });
}
