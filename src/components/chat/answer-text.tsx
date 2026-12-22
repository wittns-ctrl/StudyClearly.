"use client";

import "katex/dist/katex.min.css";
import type { Element, ElementContent } from "hast";
import { CodeIcon } from "lucide-react";
import { useEffect, type ComponentProps } from "react";
import Markdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { preloadCanvas, useCanvas } from "@/components/canvas/canvas-context";
import { Button } from "@/components/ui/button";
import { canvasLanguage, CANVAS_LANGUAGES } from "@/lib/code-errors";

// react-markdown shows raw HTML as plain text and never runs it. Links and images are dropped because
// answers may link only to the approved sites, which are shown separately.
const components: Components = {
  a: ({ children }) => <>{children}</>,
  img: () => null,
  h1: heading,
  h2: heading,
  h3: heading,
  h4: heading,
  p: ({ children }) => <p className="leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-6">{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className="list-decimal space-y-1 pl-6">
      {children}
    </ol>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 pl-4 text-muted-foreground">{children}</blockquote>
  ),
  pre: CodeBlock,
  code: ({ children }) => (
    <code className="rounded bg-muted px-1 py-0.5 font-mono text-sm">{children}</code>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto" tabIndex={0}>
      <table className="w-full text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border px-2 py-1 text-left font-medium">{children}</th>,
  td: ({ children }) => <td className="border px-2 py-1">{children}</td>,
};

function CodeBlock({ children, node }: ComponentProps<"pre"> & { node?: Element }) {
  const canvas = useCanvas();
  const code = node?.children.find(
    (child): child is Element => child.type === "element" && child.tagName === "code",
  );
  const tag = [code?.properties.className ?? []]
    .flat()
    .map(String)
    .find((name) => name.startsWith("language-"))
    ?.slice("language-".length);
  const language = canvasLanguage(tag);
  const canOpen = canvas !== null && language !== undefined;
  useEffect(() => {
    if (canOpen) preloadCanvas(language);
  }, [canOpen, language]);
  const block = (
    <pre
      tabIndex={0}
      className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-sm [&_code]:bg-transparent [&_code]:p-0"
    >
      {children}
    </pre>
  );
  if (!canOpen || !code) return block;

  const label = CANVAS_LANGUAGES.find(({ id }) => id === language)?.label;
  return (
    <div className="flex flex-col gap-1">
      {block}
      <Button
        variant="outline"
        size="lg"
        className="self-start px-3 text-sm"
        onClick={() => canvas.open(textOf(code).replace(/\n$/, ""), language)}
      >
        <CodeIcon aria-hidden />
        Open in canvas<span className="sr-only">: {label} code</span>
      </Button>
    </div>
  );
}

function textOf(node: ElementContent | Element): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(textOf).join("");
  return "";
}

function heading({ children }: ComponentProps<"h2">) {
  return <h2 className="pt-2 font-semibold">{children}</h2>;
}

export function AnswerText({ children }: { children: string }) {
  return (
    <div className="flex flex-col gap-3 wrap-anywhere [&_.katex-display]:my-0 [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex-display]:py-1">
      <Markdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={components}
      >
        {withDollarMath(children)}
      </Markdown>
    </div>
  );
}

/** Models sometimes write \( \) and \[ \], which the math plugin does not read. */
function withDollarMath(text: string) {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part // Code stays as it is.
        : part
            .replace(/\\\[([\s\S]*?)\\\]/g, (_, math) => `\n$$\n${math.trim()}\n$$\n`)
            .replace(/\\\((.*?)\\\)/g, (_, math) => `$${math.trim()}$`),
    )
    .join("");
}
