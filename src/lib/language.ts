// Finds the language of an answer, to choose a voice for it. It only has to be right for
// answers, which are at least a few words long, and needs no download.

/** Short words that are common in one language and rare in the others here. */
const WORDS: Record<string, string> = {
  en: "the is are and of to in that it you for with this was not be from by or an have can",
  fr: "le la les des est et une un du dans que qui pour pas sur avec sont ce cette au aux il elle",
  es: "el la los las es y una un del en que por para con se no su como más son está lo al",
  pt: "o a os as é e uma um do da dos das em que por para com não se mais são está ao na no",
  de: "der die das ist und ein eine nicht mit von den dem zu für auf im sind wird es sich als",
  it: "il lo la gli è e una un di del della che per con non si sono come più nel alla dei",
  nl: "de het een is en van dat niet met voor zijn op aan in er worden deze als bij ook",
  sw: "ya wa na ni kwa la za katika hii hiyo ambayo cha kama au pia vya hutumia yake kuwa",
  rw: "ni na mu ku ya cyangwa kandi iyo uyu aho kuko muri nka ari cya bya mbere iki buri yo",
};
const WORD_LANGUAGES = Object.entries(WORDS).map(
  ([language, words]) => [language, new Set(words.split(" "))] as const,
);

/** Alphabets that tell the language, or its most common one. Japanese comes before Chinese. */
const SCRIPTS: [string, RegExp][] = [
  ["ja", /[\p{Script=Hiragana}\p{Script=Katakana}]/gu],
  ["ko", /\p{Script=Hangul}/gu],
  ["zh", /\p{Script=Han}/gu],
  ["ar", /\p{Script=Arabic}/gu],
  ["ru", /\p{Script=Cyrillic}/gu],
  ["hi", /\p{Script=Devanagari}/gu],
  ["el", /\p{Script=Greek}/gu],
  ["he", /\p{Script=Hebrew}/gu],
  ["am", /\p{Script=Ethiopic}/gu],
];

/** Such as "fr", or null if it cannot tell. */
export function detectLanguage(text: string): string | null {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return null;
  for (const [language, script] of SCRIPTS) {
    // A few Greek letters are only maths.
    const share = (text.match(script)?.length ?? 0) / letters;
    if (share > (language === "ja" ? 0.1 : 0.4)) return language;
  }
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  let best: { language: string; count: number } | null = null;
  for (const [language, common] of WORD_LANGUAGES) {
    const count = words.filter((word) => common.has(word)).length;
    if (count > (best?.count ?? 0)) best = { language, count };
  }
  return best?.language ?? null;
}
