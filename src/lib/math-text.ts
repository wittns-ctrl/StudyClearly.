/** Models sometimes write \( \) and \[ \], which the math plugin does not read. */
export function withDollarMath(text: string) {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part // Code stays as it is.
        : part
            .replace(/\\\[([\s\S]*?)\\\]/g, (_, math) => `\n$$\n${math.trim()}\n$$\n`)
            .replace(/\\\((.*?)\\\)/g, (_, math) => `$${math.trim()}$`),
    )
    .join("");
}
