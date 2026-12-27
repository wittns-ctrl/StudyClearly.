/**
 * Runs in every page of Sage before the page's own code, and gives it what an app's web view
 * lacks: saving files, a voice on Android, and news for the phone's bars and back button. The
 * website needs no changes for it.
 *
 * It is text, because a finished app no longer holds the source of its functions.
 */
export const pageScript = (key: string) => `(${SCRIPT})(${JSON.stringify(key)});true;`;

const SCRIPT = String.raw`function (key) {
  if (window.sageApp) return;
  const bridge = window.ReactNativeWebView;
  const send = (message) => bridge.postMessage(JSON.stringify({ ...message, key }));

  // Files. A web view ignores links with "download".
  async function save(link) {
    try {
      const response = await fetch(link.href);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onerror = () => send({ type: "file-failed" });
      reader.onload = () =>
        send({
          type: "file",
          name: link.download || "Sage file",
          mime: blob.type || "application/octet-stream",
          base64: reader.result.split(",")[1],
        });
      reader.readAsDataURL(blob);
    } catch {
      send({ type: "file-failed" });
    }
  }
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    // A link that is not on the page sends its click to nobody else.
    if (this.hasAttribute("download") && !this.isConnected) save(this);
    else click.call(this);
  };
  document.addEventListener(
    "click",
    (event) => {
      const link = event.target.closest?.("a[download]");
      if (!link) return;
      event.preventDefault();
      save(link);
    },
    true,
  );

  // The back button.
  const moved = () => setTimeout(() => send({ type: "moved" }), 0);
  for (const name of ["pushState", "replaceState"]) {
    const change = history[name];
    history[name] = function (...details) {
      change.apply(this, details);
      moved();
    };
  }
  addEventListener("popstate", moved);

  // The colour of the theme. Drawing it turns every way of writing a colour into numbers.
  let last = "";
  function tellColour() {
    const root = document.documentElement;
    const colour = getComputedStyle(root).getPropertyValue("--background").trim();
    if (!colour || colour === last) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const brush = canvas.getContext("2d");
    if (!brush) return;
    last = colour;
    brush.fillStyle = colour;
    brush.fillRect(0, 0, 1, 1);
    send({ type: "colour", rgb: [...brush.getImageData(0, 0, 1, 1).data].slice(0, 3) });
  }
  addEventListener("DOMContentLoaded", () => {
    tellColour();
    new MutationObserver(tellColour).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
  });
  addEventListener("load", tellColour);

  // Reading aloud. Android's web view has no voices, so the phone says it.
  const waiting = new Map();
  let voices = [];
  let count = 0;
  if (!window.speechSynthesis) {
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
        this.voice = null;
        this.lang = "";
      }
    };
    window.speechSynthesis = {
      getVoices: () => voices,
      speak(part) {
        waiting.set(++count, part);
        send({ type: "speak", id: count, text: part.text, voice: part.voice?.voiceURI });
      },
      cancel() {
        if (waiting.size === 0) return;
        const stopped = [...waiting.values()];
        waiting.clear();
        send({ type: "quiet" });
        setTimeout(() => stopped.forEach((part) => part.onerror?.({ error: "canceled" })), 0);
      },
    };
    send({ type: "voices" });
  }

  // What the app calls.
  window.sageApp = {
    setVoices(list) {
      voices = list;
    },
    spoken(id, isDone) {
      const part = waiting.get(id);
      waiting.delete(id);
      if (isDone) part?.onend?.();
      else part?.onerror?.({ error: "synthesis-failed" });
    },
  };
}`;
