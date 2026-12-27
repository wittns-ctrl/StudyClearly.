// The apps that visitors can download. The files are on the project's Releases page on GitHub; the
// README says how to publish new ones. The names there must stay the same as here.

const NEWEST = "https://github.com/wittns-ctrl/StudyClearly./releases/latest/download";

export type AppId = "android" | "windows" | "fedora" | "ubuntu";

export type App = {
  id: AppId;
  label: string;
  href: string;
  /** What someone on slow or paid internet wants to know first. */
  size: string;
  /** How to install it, in short steps. */
  steps: string[];
};

export const APPS: App[] = [
  {
    id: "android",
    label: "Android",
    href: `${NEWEST}/Sage-Android.apk`,
    size: "51 MB",
    steps: [
      "Open the file you downloaded.",
      "If your phone asks, allow your browser to install apps. You can turn this off again later.",
    ],
  },
  {
    id: "windows",
    label: "Windows",
    href: `${NEWEST}/Sage-Windows.exe`,
    size: "113 MB",
    steps: [
      "Open the file you downloaded.",
      "Windows may warn you, because it does not know this app yet. Choose More info, then Run anyway.",
    ],
  },
  {
    id: "ubuntu",
    label: "Ubuntu",
    href: `${NEWEST}/Sage-Ubuntu.deb`,
    size: "100 MB",
    steps: [
      "Open a terminal in the folder with the file.",
      "Run: sudo apt install ./Sage-Ubuntu.deb",
    ],
  },
  {
    id: "fedora",
    label: "Fedora",
    href: `${NEWEST}/Sage-Fedora.rpm`,
    size: "89 MB",
    steps: [
      "Open a terminal in the folder with the file.",
      "Run: sudo dnf install ./Sage-Fedora.rpm",
    ],
  },
];

/** Whether the page is open in the phone app (it adds SageApp) or the desktop app. */
export const inApp = (userAgent: string) => /SageApp|Electron/.test(userAgent);

/** The app for a visitor's device, from their browser's name, or null if there is none for it. */
export function appFor(userAgent: string): AppId | null {
  if (/Android/.test(userAgent)) return "android";
  if (/Windows NT/.test(userAgent)) return "windows";
  if (/Ubuntu/.test(userAgent)) return "ubuntu";
  if (/Fedora/.test(userAgent)) return "fedora";
  return null;
}

/** The visitor's own app first. */
export const inOrder = (own: AppId | null) =>
  [...APPS].sort((a, b) => Number(b.id === own) - Number(a.id === own));
