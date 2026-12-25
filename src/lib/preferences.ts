// The ids are stored in public.profiles, which has matching check constraints.
export const EDUCATION_LEVELS = [
  { id: "primary", label: "Primary school" },
  { id: "secondary", label: "Secondary or High school" },
  { id: "university", label: "University" },
  { id: "self_learner", label: "Self-learner or Adult" },
  { id: "not_sure", label: "Not sure" },
] as const;

export const LEARNING_STYLES = [
  { id: "step_by_step", label: "Step by step" },
  { id: "examples", label: "With examples" },
  { id: "short_summary", label: "Short summary" },
  { id: "comparisons", label: "Explain with everyday comparisons" },
] as const;

export const MAX_LEARNING_STYLES = 2;

export type EducationLevel = (typeof EDUCATION_LEVELS)[number]["id"];
export type LearningStyle = (typeof LEARNING_STYLES)[number]["id"];

export type Preferences = {
  educationLevel: EducationLevel | null;
  learningStyles: LearningStyle[];
};

export const NO_PREFERENCES: Preferences = { educationLevel: null, learningStyles: [] };

/** The choices for one chat. Hints first is never remembered for the next one. */
export type ChatPreferences = Preferences & { hintsFirst: boolean };

/** Validates untrusted values, or returns null if they are not allowed. */
export function toPreferences(levelId: unknown, styleIds: unknown): Preferences | null {
  const level = EDUCATION_LEVELS.find(({ id }) => id === levelId);
  if (levelId && !level) return null;

  if (!Array.isArray(styleIds)) return null;
  const chosen = new Set<unknown>(styleIds);
  const styles = LEARNING_STYLES.filter(({ id }) => chosen.has(id));
  if (styles.length !== chosen.size || styles.length > MAX_LEARNING_STYLES) return null;

  return {
    educationLevel: level?.id ?? null,
    learningStyles: styles.map(({ id }) => id),
  };
}

/** Reads preferences from a submitted form, or returns null if they are invalid. */
export function parsePreferences(formData: FormData): Preferences | null {
  return toPreferences(formData.get("educationLevel"), formData.getAll("learningStyles"));
}

/** The same for the choices of one chat, sent as an object. */
export function toChatPreferences(value: unknown): ChatPreferences | null {
  const chosen = (value ?? {}) as Record<string, unknown>;
  const preferences = toPreferences(chosen.educationLevel, chosen.learningStyles);
  return preferences && { ...preferences, hintsFirst: chosen.hintsFirst === true };
}
