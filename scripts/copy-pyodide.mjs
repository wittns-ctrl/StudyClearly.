// Copies the Python runtime into public/pyodide/<version>, so learners' browsers load it from
// our own site rather than another company's. The version in the path lets browsers keep the
// files (see next.config.ts). Runs before `npm run dev` and `npm run build`. Not committed.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";

const source = "node_modules/pyodide";
const { version } = JSON.parse(readFileSync(`${source}/package.json`, "utf8"));
const target = `public/pyodide/${version}`;
const files = [
  "pyodide.mjs",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
];
if (!files.every((file) => existsSync(`${target}/${file}`))) {
  // Only this version is kept.
  rmSync("public/pyodide", { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const file of files) copyFileSync(`${source}/${file}`, `${target}/${file}`);
  console.log(`Copied Python ${version} to ${target}`);
}
