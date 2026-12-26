"use client";

/** Text boxes and lists that a person fills in. Hidden fields, buttons, files and choices are not. */
const TYPED =
  "textarea, select, input:not([type=hidden], [type=submit], [type=button], [type=reset], [type=file], [type=radio], [type=checkbox])";

/**
 * For a form's onSubmit: empties its fields after each try, whether it works or not. It waits
 * until the values were read, so the request still sends them. Not for searches, or for forms that
 * change something saved.
 */
export function clearAfterSubmit(event: { target: EventTarget; currentTarget: HTMLFormElement }) {
  const form = event.currentTarget;
  // React also reports the forms in windows that were opened from inside this one.
  if (event.target !== form) return;
  setTimeout(() => {
    for (const field of form.querySelectorAll<HTMLInputElement>(TYPED)) {
      if (!field.value) continue;
      // React notices a new value only when it is set like this, followed by an event.
      const type = Object.getPrototypeOf(field);
      Object.getOwnPropertyDescriptor(type, "value")!.set!.call(field, "");
      const event = field.matches("select") ? "change" : "input";
      field.dispatchEvent(new Event(event, { bubbles: true }));
    }
  });
}
