// Runs learners' Python with Pyodide, inside the sandboxed runner (sandbox.html).
let loading = null;

self.onmessage = async ({ data }) => {
  const { runId, code, stdin, indexURL } = data;
  const post = (message) => self.postMessage({ ...message, runId });

  let pyodide;
  try {
    if (!loading) {
      post({ type: "status", text: "Loading Python… The first time takes a while." });
      loading = import(`${indexURL}pyodide.mjs`).then(({ loadPyodide }) => loadPyodide({ indexURL }));
    }
    pyodide = await loading;
  } catch {
    loading = null;
    post({ type: "done", error: "Python could not be loaded. Check your connection and try again." });
    return;
  }

  // Lines from the Input box answer input(), one line each.
  const lines = stdin === "" ? [] : stdin.replace(/\n$/, "").split("\n");
  let askedForInput = false;
  pyodide.setStdin({
    stdin: () => {
      if (lines.length > 0) return lines.shift();
      askedForInput = true;
      return null;
    },
  });
  pyodide.setStdout({ batched: (text) => post({ type: "output", stream: "stdout", text: `${text}\n` }) });
  pyodide.setStderr({ batched: (text) => post({ type: "output", stream: "stderr", text: `${text}\n` }) });

  const globals = pyodide.globals.get("dict")();
  globals.set("__name__", "__main__");
  post({ type: "started" });
  try {
    await pyodide.runPythonAsync(code, { globals, filename: "main.py" });
    post({ type: "done" });
  } catch (error) {
    let message = learnerTraceback(String(error.message ?? error));
    if (askedForInput && /EOFError/.test(message)) {
      message += "\nYour program asked for input. Type each answer on its own line in the Input box.";
    }
    post({ type: "done", error: message });
  } finally {
    globals.destroy();
  }
};

/** Keeps only the parts of a traceback that point at the learner's own code. */
function learnerTraceback(text) {
  const kept = [];
  let keep = true;
  for (const line of text.split("\n")) {
    if (line.startsWith('  File "')) keep = line.startsWith('  File "main.py"');
    else if (!line.startsWith(" ")) keep = true;
    if (keep) kept.push(line);
  }
  return kept.join("\n").trim();
}
