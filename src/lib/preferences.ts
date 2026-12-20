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

/** Reads preferences from a submitted form, or returns null if they are invalid. */
export function parsePreferences(formData: FormData): Preferences | null {
  const levelId = formData.get("educationLevel");
  const level = EDUCATION_LEVELS.find(({ id }) => id === levelId);
  if (levelId && !level) return null;

  const styleIds = new Set(formData.getAll("learningStyles"));
  const styles = LEARNING_STYLES.filter(({ id }) => styleIds.has(id));
  if (styles.length !== styleIds.size || styles.length > MAX_LEARNING_STYLES) return null;

  return {
    educationLevel: level?.id ?? null,
    learningStyles: styles.map(({ id }) => id),
  };
}
