/** What a new password needs. Checked while typing and again on the server, never at log-in. */
export const PASSWORD_RULES = [
  { label: "8+ characters", test: (password: string) => password.length >= 8 },
  { label: "1 uppercase letter", test: (password: string) => /\p{Lu}/u.test(password) },
  { label: "1 lowercase letter", test: (password: string) => /\p{Ll}/u.test(password) },
  { label: "1 number", test: (password: string) => /\p{Nd}/u.test(password) },
];

/** Says what is missing, or returns null if the password is good enough. */
export function passwordProblem(password: string) {
  const missing = PASSWORD_RULES.filter(({ test }) => !test(password));
  if (missing.length === 0) return null;
  return `Your password still needs: ${missing.map(({ label }) => label).join(", ")}.`;
}
