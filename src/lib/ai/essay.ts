import "server-only";
import {
  findKind,
  NOT_A_DRAFT,
  readAiFeedback,
  readAiOrder,
  readAiPlan,
  type EssayFeedback,
  type EssayPart,
} from "@/lib/essay";
import type { Reviewed } from "@/lib/essays";
import type { EducationLevel } from "@/lib/preferences";
import { parseAiJson } from "@/lib/quiz";
import { generate, levelPrompt, RefusedError, screened } from "./generate";
import {
  ESSAY_FEEDBACK_SCHEMA,
  ESSAY_ORDER_SCHEMA,
  ESSAY_PLAN_SCHEMA,
  ESSAY_WRITE_YOURSELF,
  essayFeedbackPrompt,
  essayOrderPrompt,
  essayPlanPrompt,
} from "./settings";

type Task = { kind: string; question: string };

const taskOf = ({ kind, question }: Task) => ({
  kind: findKind(kind)?.label ?? "Essay",
  task: question,
});

/** Questions that help the learner find ideas of their own. */
export function writePlanQuestions(task: Task, level: EducationLevel | null): Promise<string[]> {
  return screened([task.question], (cancel) =>
    generate(
      essayPlanPrompt(levelPrompt(level)),
      JSON.stringify(taskOf(task)),
      (text) => readAiPlan(parseAiJson(text)),
      cancel,
      ESSAY_PLAN_SCHEMA,
    ),
  );
}

/** Puts the learner's ideas in an order, without adding any. */
export function orderIdeas(
  task: Task,
  ideas: string[],
  level: EducationLevel | null,
): Promise<EssayPart[]> {
  const numbered = ideas.map((idea, index) => ({ number: index + 1, idea }));
  return screened([task.question, ideas.join("\n")], (cancel) =>
    generate(
      essayOrderPrompt(levelPrompt(level)),
      JSON.stringify({ ...taskOf(task), ideas: numbered }),
      (text) => readAiOrder(parseAiJson(text), ideas),
      cancel,
      ESSAY_ORDER_SCHEMA,
    ),
  );
}

/** Feedback on a draft, never a better text. `last` is the draft before, with its feedback. */
export async function writeFeedback(
  task: Task & { draft: string },
  last: Reviewed | null,
  level: EducationLevel | null,
): Promise<EssayFeedback> {
  const feedback = await screened([task.question, task.draft], (cancel) =>
    generate(
      essayFeedbackPrompt(levelPrompt(level), last !== null),
      JSON.stringify({
        ...taskOf(task),
        draft: task.draft,
        ...(last && {
          earlierDraft: last.draft,
          earlierAdvice: last.feedback.points.map(({ title, ask }) => `${title}: ${ask}`),
        }),
      }),
      (text) => readAiFeedback(parseAiJson(text), task.draft),
      cancel,
      ESSAY_FEEDBACK_SCHEMA,
    ),
  );
  if (feedback === NOT_A_DRAFT) throw new RefusedError(ESSAY_WRITE_YOURSELF);
  return last ? feedback : { ...feedback, better: [] };
}
