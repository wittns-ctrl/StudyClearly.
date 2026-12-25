import "server-only";
import { readAiCards } from "@/lib/flashcards";
import type { EducationLevel } from "@/lib/preferences";
import { parseAiJson } from "@/lib/quiz";
import type { Attachment } from "@/lib/uploads";
import { generate, generateFromFile, levelPrompt, withTopics } from "./generate";
import { CARDS_SCHEMA, cardsPrompt } from "./settings";

const MAX_MATERIAL_LENGTH = 20_000;

/** Makes flashcards from saved answers, oldest first. The latest ones that fit are used. */
export function writeCards(
  answers: string[],
  level: EducationLevel | null,
  /** The learner's topics so far, to use again if one fits. */
  topics: string[],
) {
  const material: string[] = [];
  let length = 0;
  for (const answer of answers.toReversed()) {
    length += answer.length;
    if (length > MAX_MATERIAL_LENGTH && material.length > 0) break;
    material.unshift(answer.slice(0, MAX_MATERIAL_LENGTH));
  }
  return generate(
    withTopics(cardsPrompt(levelPrompt(level)), topics),
    material.join("\n\n---\n\n"),
    (text) => readAiCards(parseAiJson(text)),
    new AbortController().signal,
    CARDS_SCHEMA,
  );
}

/** Makes flashcards from a learner's file. */
export function writeFileCards(
  attachment: Attachment,
  level: EducationLevel | null,
  topics: string[],
) {
  return generateFromFile(
    withTopics(cardsPrompt(levelPrompt(level)), topics),
    attachment,
    readAiCards,
    CARDS_SCHEMA,
  );
}
