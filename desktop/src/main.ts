import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  screen,
  session,
  shell,
  type MenuItemConstructorOptions,
  type Rectangle,
} from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fromGoogle, isOwnPage, placeOf, SITE_URL, toGoogle } from "../../mobile/src/links";

// Sage for Fedora, Ubuntu and Windows: the live website, in a window of its own. The rules for
// links and Google sign-in are the phone app's.

const PROTOCOL = "sage";
const CREAM = "#e9f0da";
const OFFLINE_PAGE = join(__dirname, "..", "assets", "offline.html");
/** Some networks block an address without an answer, and the window would stay empty. */
const PATIENCE_MS = 30_000;
/** A page stopped loading because another one began. */
const ABORTED = -3;

let window: BrowserWindow | null = null;

// Linux reads aloud through its own speech service, which Chromium leaves off.
if (process.platform === "linux") app.commandLine.appendSwitch("enable-speech-dispatcher");

// A second start only brings the window back. It also carries the address that ends Google sign-in.
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", (_event, args) => {
    show();
    finishGoogle(args);
  });
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(start);
} else {
  app.quit();
}

function start() {
  if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL);
  Menu.setApplicationMenu(Menu.buildFromTemplate(MENU));
  limitPermissions();
  openWindow();
  finishGoogle(process.argv);
}

function openWindow() {
  const place = readPlace();
  window = new BrowserWindow({
    ...place.bounds,
    minWidth: 360,
    minHeight: 500,
    title: "Sage",
    backgroundColor: CREAM,
    icon: join(__dirname, "..", "assets", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      // The website gets nothing that it does not have in a browser.
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });
  if (place.isMaximized) window.maximize();
  window.on("close", savePlace);
  window.on("closed", () => {
    window = null;
  });

  const page = window.webContents;
  page.on("will-navigate", (event) => {
    if (!mayOpen(event.url)) event.preventDefault();
  });
  page.on("will-redirect", (event) => {
    if (event.isMainFrame && !mayOpen(event.url)) event.preventDefault();
  });
  page.on("will-frame-navigate", (event) => {
    if (!event.isMainFrame && placeOf(event.url, false) !== "app") event.preventDefault();
  });
  page.setWindowOpenHandler(({ url }) => {
    if (mayOpen(url)) void page.loadURL(url);
    return { action: "deny" };
  });
  page.on("did-fail-load", (_event, code, _reason, _url, isMainFrame) => {
    if (isMainFrame && code !== ABORTED) showOffline();
  });
  page.on("render-process-gone", (_event, { reason }) => {
    if (reason !== "clean-exit") page.reload();
  });
  page.on("context-menu", (_event, { isEditable, selectionText, editFlags }) => {
    const items: MenuItemConstructorOptions[] = [];
    if (isEditable) items.push({ role: "cut", enabled: editFlags.canCut });
    if (isEditable || selectionText) items.push({ role: "copy", enabled: editFlags.canCopy });
    if (isEditable) items.push({ role: "paste", enabled: editFlags.canPaste });
    if (items.length > 0) Menu.buildFromTemplate(items).popup();
  });

  open(SITE_URL);
}

function open(address: string) {
  const page = window?.webContents;
  if (!page) return;
  const timer = setTimeout(showOffline, PATIENCE_MS);
  const answered = () => clearTimeout(timer);
  page.once("did-navigate", answered);
  page.once("destroyed", answered);
  // did-fail-load shows what went wrong.
  void page.loadURL(address).catch(answered);
}

const showOffline = () =>
  void window?.loadFile(OFFLINE_PAGE, { query: { site: SITE_URL } }).catch(() => {});

function show() {
  if (!window) return openWindow();
  if (window.isMinimized()) window.restore();
  window.focus();
}

/** Sage's own pages open here. Google and other websites open in the learner's browser. */
function mayOpen(address: string) {
  const place = placeOf(address, true);
  if (place === "google") continueWithGoogle(address);
  if (place === "outside") void shell.openExternal(address).catch(() => {});
  return place === "app";
}

function continueWithGoogle(address: string) {
  void shell.openExternal(toGoogle(address)).catch(() => {});
  // The button on the page would stay busy.
  open(`${SITE_URL}/login`);
  if (!window) return;
  void dialog.showMessageBox(window, {
    type: "info",
    title: "Continue with Google",
    message: "Finish in your browser",
    detail:
      "Choose your Google account there. If your browser asks to open Sage, say yes, and you will be logged in here.",
    buttons: ["OK"],
  });
}

/** The browser starts Sage again with the address that Google sign-in ends at. */
function finishGoogle(args: string[]) {
  const page = args.map(fromGoogle).find((address) => address !== null);
  if (page) open(page);
}

/** Sage needs the microphone, for spoken questions, and the clipboard, for "Copy". */
function limitPermissions() {
  const allowed = ["media", "clipboard-sanitized-write", "fullscreen"];
  session.defaultSession.setPermissionRequestHandler((page, permission, decide, details) => {
    const wantsCamera = "mediaTypes" in details && !!details.mediaTypes?.includes("video");
    decide(allowed.includes(permission) && !wantsCamera && isOwnPage(page.getURL()));
  });
  session.defaultSession.setPermissionCheckHandler(
    (page, permission) => allowed.includes(permission) && !!page && isOwnPage(page.getURL()),
  );
}

type Place = { bounds: Partial<Rectangle>; isMaximized: boolean };

const placeFile = () => join(app.getPath("userData"), "window.json");

/** Where the window was last time, unless that screen is no longer there. */
function readPlace(): Place {
  const usual: Place = { bounds: { width: 1280, height: 860 }, isMaximized: false };
  try {
    const { bounds, isMaximized } = JSON.parse(readFileSync(placeFile(), "utf8"));
    const { x, y, width, height } = bounds;
    if (![x, y, width, height].every(Number.isInteger)) return usual;
    const area = screen.getDisplayMatching(bounds).workArea;
    const isOnScreen =
      x < area.x + area.width && x + width > area.x && y < area.y + area.height && y >= area.y;
    return {
      bounds: isOnScreen ? { x, y, width, height } : { width, height },
      isMaximized: isMaximized === true,
    };
  } catch {
    return usual;
  }
}

function savePlace() {
  if (!window) return;
  const place = { bounds: window.getNormalBounds(), isMaximized: window.isMaximized() };
  try {
    writeFileSync(placeFile(), JSON.stringify(place));
  } catch {
    // The window opens at its usual size next time.
  }
}

/** Hidden until Alt is pressed. It also gives the usual keyboard shortcuts. */
const MENU: MenuItemConstructorOptions[] = [
  {
    label: "Sage",
    submenu: [
      { label: "Home", accelerator: "Alt+Home", click: () => open(SITE_URL) },
      {
        label: "Back",
        accelerator: "Alt+Left",
        click: () => window?.webContents.navigationHistory.goBack(),
      },
      {
        label: "Forward",
        accelerator: "Alt+Right",
        click: () => window?.webContents.navigationHistory.goForward(),
      },
      { type: "separator" },
      { role: "quit" },
    ],
  },
  { role: "editMenu" },
  {
    label: "View",
    submenu: [
      { role: "reload" },
      { type: "separator" },
      { role: "zoomIn" },
      { role: "zoomOut" },
      { role: "resetZoom" },
      { type: "separator" },
      { role: "togglefullscreen" },
    ],
  },
];
