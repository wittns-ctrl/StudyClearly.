import { describe, expect, it } from "vitest";
import { detectLanguage } from "@/lib/language";
import { pickVoice, toPieces } from "@/lib/read-aloud";

describe("the words read aloud", () => {
  it("says formulas as signs, and leaves out marks, code and drawings", () => {
    const answer = [
      "## Solve it",
      "Take **both** sides: $x^2 - 4 = 0$. Then \\(x = \\frac{1}{2}\\).",
      "- One",
      "- Two",
      "```python\nprint('hello')\n```",
      '```graph\n{"functions": ["x^2"], "x": [0, 1]}\n```',
      "The end.",
    ].join("\n\n");
    expect(toPieces(answer)).toEqual([
      "Solve it",
      "Take both sides:",
      "x² − 4 = 0. Then x = 1/2.",
      "One",
      "Two",
      "The end.",
    ]);
  });

  it("leaves out code that never ends, and code in a list", () => {
    expect(toPieces("Look:\n```js\nlet a = 1;")).toEqual(["Look:"]);
    expect(toPieces("1. Run it:\n   ```js\n   let a;\n   ```\n2. Done")).toEqual([
      "1. Run it:",
      "2. Done",
    ]);
  });

  it("keeps every piece short without losing a word", () => {
    const long = `${"Plants use light, water and air to make sugar ".repeat(20).trim()}.`;
    const pieces = toPieces(long);
    expect(Math.max(...pieces.map((piece) => piece.length))).toBeLessThanOrEqual(180);
    expect(pieces.join(" ")).toBe(long);
    const chinese = "植物利用光水和空气制造糖分".repeat(30);
    expect(toPieces(chinese).join("")).toBe(chinese);
  });

  it("does not stop after a number", () => {
    expect(toPieces("1. Add 3.5 to both sides.")).toEqual(["1. Add 3.5 to both sides."]);
  });
});

describe("the language of an answer", () => {
  it.each([
    ["en", "A valley is low land between hills, and a river often runs in it."],
    ["fr", "La lumière du soleil est composée de toutes les couleurs."],
    ["es", "La luz del sol se compone de todos los colores y el cielo es azul."],
    ["pt", "A luz do sol é uma mistura de todas as cores e não é branca."],
    ["de", "Das Licht der Sonne ist eine Mischung aus allen Farben."],
    ["sw", "Mwanga wa jua ni mchanganyiko wa rangi zote na anga ni ya bluu."],
    ["rw", "Amazi ni ingenzi ku buzima bwa muntu kandi aboneka mu migezi no mu biyaga."],
    ["ar", "ضوء الشمس مزيج من كل الألوان."],
    ["ru", "Свет солнца состоит из всех цветов."],
    ["ja", "太陽の光はすべての色を含んでいます。"],
    ["zh", "太阳光由所有颜色组成。"],
  ])("knows %s", (language, text) => expect(detectLanguage(text)).toBe(language));

  it("is not misled by Greek letters in maths, and can say that it does not know", () => {
    expect(detectLanguage("The area is π r² and the angle is θ.")).toBe("en");
    expect(detectLanguage("x² − 4 = 0")).toBeNull();
    expect(detectLanguage("12 + 5")).toBeNull();
  });
});

describe("the voice", () => {
  const voice = (lang: string, localService = true, isDefault = false) => ({
    lang,
    localService,
    default: isDefault,
  });
  it("speaks the language of the answer, as the learner's own country does", () => {
    const voices = [voice("en-US", true, true), voice("en_GB"), voice("fr-FR")];
    expect(pickVoice(voices, "en", ["en-GB"])).toBe(voices[1]);
    expect(pickVoice(voices, "en", ["rw-RW"])).toBe(voices[0]);
    expect(pickVoice(voices, "fr", ["en-GB"])).toBe(voices[2]);
  });
  it("is never one that sends the text away, nor one of another language", () => {
    expect(pickVoice([voice("fr-FR", false), voice("en-US")], "fr", ["fr-FR"])).toBeNull();
    // Filipino is not Finnish.
    expect(pickVoice([voice("fil-PH")], "fi", [])).toBeNull();
  });
});
