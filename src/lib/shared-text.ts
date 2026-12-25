// The rules for everything that learners show to each other. Nothing in it may help a stranger to
// reach a child outside Sage.

export const MAX_NAME_LENGTH = 30;

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const LINK =
  /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|net|org|io|me|co|rw|gg|app|link|ly|info)\b(?!\()/i;
// Starts like a phone number, so that long numbers in sums are left alone.
const PHONE = /(?<![\d.,])(?:\+\d|0[1-9])(?:[ -]?\d){7,13}(?![\d.,]*\d)/;

/** An email address, a link or a phone number. */
export const hasContactDetails = (text: string) =>
  EMAIL.test(text) || LINK.test(text) || PHONE.test(text);

export const cleanName = (name: string) => name.normalize("NFC").trim().replace(/\s+/g, " ");

/** Why a name cannot be used, or null. The safety check comes after this. */
export function nameProblem(name: string): string | null {
  const text = cleanName(name);
  if (!text) return "Type a name.";
  if (text.length > MAX_NAME_LENGTH) return `Use at most ${MAX_NAME_LENGTH} letters.`;
  if (hasContactDetails(text)) return "Leave out phone numbers, email addresses and links.";
  if (!/^[\p{L}\p{M}\p{N} .'’-]+$/u.test(text) || !/\p{L}/u.test(text)) {
    return "Use letters, such as a first name or a nickname.";
  }
  return (text.match(/\p{N}/gu)?.length ?? 0) > 3 ? "Use fewer numbers." : null;
}
