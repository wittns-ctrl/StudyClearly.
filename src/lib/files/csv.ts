/**
 * Flashcards as a table for Excel, Google Sheets and apps such as Anki. The mark at the start
 * tells Excel that the letters are Unicode.
 */
export const toCsv = (cards: { front: string; back: string }[]): string =>
  `\ufeff${[["Front", "Back"], ...cards.map(({ front, back }) => [front, back])]
    .map((row) => row.map(cell).join(","))
    .join("\r\n")}\r\n`;

function cell(value: string): string {
  // Spreadsheets would work out "=2+3" or run it; a space keeps it as text.
  const safe = /^[=+@\t\r]|^-(?!\d+([.,]\d+)?$)/.test(value) ? ` ${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
