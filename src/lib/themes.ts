// Colour themes. The colours are in src/app/globals.css, under [data-theme="<id>"]. The ids are
// stored in learners' browsers, so never rename one.

export const THEMES = [
  { id: "forest", label: "Forest" },
  { id: "ocean", label: "Ocean" },
  { id: "lavender", label: "Lavender" },
  { id: "rose", label: "Rose" },
  { id: "amber", label: "Amber" },
  { id: "dark", label: "Dark" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "forest";
export const THEME_KEY = "sage-theme";

export function toTheme(value: unknown): ThemeId {
  return THEMES.find(({ id }) => id === value)?.id ?? DEFAULT_THEME;
}

/** Runs in <head>, before anything is drawn, so a page never shows the wrong colours first. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(${JSON.stringify(
  THEMES.map(({ id }) => id),
)}.includes(t))document.documentElement.dataset.theme=t}catch(e){}`;
