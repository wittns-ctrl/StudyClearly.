// Runs Python and JavaScript on the learner's own device, never on our server.
// The code runs in public/canvas/sandbox.html, framed with sandbox="allow-scripts" and no
// allow-same-origin, so it cannot reach the site's cookies, storage or pages.

import pyodide from "pyodide/package.json";

export type RunHandlers = {
  /** Text the program printed. */
  output: (text: string, stream: "stdout" | "stderr") => void;
  /** Progress, such as Python loading. */
  status: (text: string) => void;
  /** The run ended. error is set when it failed or was stopped. */
  done: (error?: string) => void;
};

export const RUN_TIME_LIMIT_MS = 10_000;
// Loading Python can take a while on slow connections.
const LOAD_TIME_LIMIT_MS = 120_000;
export const MAX_OUTPUT_LENGTH = 20_000;
const STOPPED = "Stopped.";
const TOO_MUCH_OUTPUT = "Stopped: the program printed too much.";
const LOAD_FAILED = "Loading took too long. Check your connection and try again.";
/** Ways a run can end that are not caused by the code itself. */
export const NOT_CODE_PROBLEMS = [
  STOPPED,
  LOAD_FAILED,
  // From public/canvas/python-worker.mjs.
  "Python could not be loaded. Check your connection and try again.",
];

type RunnerMessage =
  | { type: "ready" }
  | { type: "status"; runId: number; text: string }
  | { type: "started"; runId: number }
  | { type: "output"; runId: number; stream: "stdout" | "stderr"; text: string }
  | { type: "done"; runId: number; error?: string };

/** One hidden sandbox. Stopping a run removes it, which ends any endless loop at once. */
export class Runner {
  private frame: HTMLIFrameElement | null = null;
  private ready: Promise<void> | null = null;
  private runId = 0;
  private finish: ((error?: string) => void) | null = null;

  private readonly onMessage = new Set<(message: RunnerMessage) => void>();

  private open() {
    if (this.ready) return this.ready;
    const frame = document.createElement("iframe");
    frame.sandbox.add("allow-scripts");
    frame.src = `/canvas/sandbox.html?python=${encodeURIComponent(pyodide.version)}`;
    frame.title = "Code runner";
    frame.hidden = true;
    this.frame = frame;
    this.ready = new Promise((resolve) => {
      const listen = (event: MessageEvent) => {
        if (event.source !== frame.contentWindow) return;
        const message = event.data as RunnerMessage;
        if (message?.type === "ready") resolve();
        else for (const handler of this.onMessage) handler(message);
      };
      window.addEventListener("message", listen);
      this.close = () => {
        window.removeEventListener("message", listen);
        frame.remove();
        this.frame = null;
        this.ready = null;
      };
    });
    document.body.append(frame);
    return this.ready;
  }

  private close = () => {};

  run(language: "python" | "javascript", code: string, stdin: string, on: RunHandlers) {
    this.stop();
    this.onMessage.clear();
    const runId = ++this.runId;
    let length = 0;
    let timer = window.setTimeout(() => stopWith(LOAD_FAILED), LOAD_TIME_LIMIT_MS);

    const finish = (error?: string) => {
      if (this.finish !== finish) return;
      this.finish = null;
      window.clearTimeout(timer);
      on.done(error);
    };
    const stopWith = (error: string) => {
      this.close();
      finish(error);
    };
    const handle = (message: RunnerMessage) => {
      if (!("runId" in message) || message.runId !== runId) return;
      if (message.type === "status") on.status(message.text);
      else if (message.type === "started") {
        window.clearTimeout(timer);
        timer = window.setTimeout(
          () =>
            stopWith(
              `Stopped after ${RUN_TIME_LIMIT_MS / 1000} seconds. Check for a loop that never ends.`,
            ),
          RUN_TIME_LIMIT_MS,
        );
      } else if (message.type === "output") {
        const room = MAX_OUTPUT_LENGTH - length;
        length += message.text.length;
        on.output(message.text.slice(0, room), message.stream);
        if (length > MAX_OUTPUT_LENGTH) {
          if (this.finish === finish) stopWith(TOO_MUCH_OUTPUT);
          else this.close();
        }
      } else if (message.type === "done") {
        // JavaScript can print after it has finished, from timers and promises.
        if (this.finish === finish) finish(message.error);
        else if (message.error) on.output(`${message.error}\n`, "stderr");
      }
    };

    this.finish = finish;
    this.onMessage.add(handle);
    void this.open().then(() => {
      if (this.finish !== finish) return;
      this.frame?.contentWindow?.postMessage({ type: "run", runId, language, code, stdin }, "*");
    });
  }

  /** Stops the current run, if any. */
  stop() {
    if (!this.finish) return;
    const finish = this.finish;
    this.close();
    finish(STOPPED);
  }

  dispose() {
    this.stop();
    this.onMessage.clear();
    this.close();
  }
}
