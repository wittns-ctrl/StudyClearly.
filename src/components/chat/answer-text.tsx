"use client";

import "katex/dist/katex.min.css";
import type { ComponentProps } from "react";
import Markdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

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
  pre: ({ children }) => (
    <pre
      tabIndex={0}
      className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-sm [&_code]:bg-transparent [&_code]:p-0"
    >
      {children}
    </pre>
  ),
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
