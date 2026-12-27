// What a page of Sage may ask the phone to do. The script in page-script.ts sends these.

export type PageMessage =
  /** The page changed without loading, so the back button may have changed too. */
  | { type: "moved" }
  /** The colour behind the page, as red, green and blue. */
  | { type: "colour"; rgb: [number, number, number] }
  | { type: "file"; name: string; mime: string; base64: string }
  | { type: "file-failed" }
  | { type: "voices" }
  | { type: "speak"; id: number; text: string; voice: string }
  | { type: "quiet" };

/** About 30 MB, more than any file that Sage makes. */
const MAX_BASE64 = 40_000_000;
const MAX_SPOKEN = 1_000;

/**
 * Null unless the message is one of ours. Code that a learner runs in the canvas can send messages
 * too, but does not know the `key`, which is new each time the app starts.
 */
export function readMessage(raw: string, key: string): PageMessage | null {
  let message: Record<string, unknown>;
  try {
    message = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!message || typeof message !== "object" || message.key !== key) return null;
  const { type, id, text, voice, name, mime, base64, rgb } = message;
  switch (type) {
    case "moved":
    case "file-failed":
    case "voices":
    case "quiet":
      return { type };
    case "colour":
      return Array.isArray(rgb) && rgb.length === 3 && rgb.every(isColourPart)
        ? { type, rgb: rgb as [number, number, number] }
        : null;
    case "speak":
      return Number.isInteger(id) && isText(text, MAX_SPOKEN) && isText(voice, 200)
        ? { type, id: id as number, text, voice }
        : null;
    case "file":
      return isText(name, 200) && isText(mime, 200) && isText(base64, MAX_BASE64)
        ? { type, name: safeName(name), mime, base64 }
        : null;
    default:
      return null;
  }
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max;

const isColourPart = (value: unknown) =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 255;

/** Never a path to another folder. */
const safeName = (name: string) =>
  name
    .replace(/[\\/:*?"<>|\p{C}]+/gu, " ")
    .replace(/^[. ]+/, "")
    .trim() || "Sage file";

/** Whether dark letters are readable on a colour. */
export const isLight = ([red, green, blue]: [number, number, number]) =>
  red * 0.299 + green * 0.587 + blue * 0.114 > 140;
