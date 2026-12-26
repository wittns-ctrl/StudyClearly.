const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password"];

/** Pages with only a log-in or password form. They stand alone, without the learner's menus. */
export const isAuthPage = (path: string) => AUTH_PAGES.includes(path);
