"use client";

import { useEffect, useEffectEvent, useRef } from "react";

// Sends the page's console output and errors to the canvas. It is put on the same line as
// the learner's first line, so error line numbers still match their code.
const REPORTER = `<script>(()=>{const send=(type,text)=>parent.postMessage({sagePreview:true,type,text},"*");const show=(v)=>{if(typeof v==="string")return v;try{return JSON.stringify(v)??String(v)}catch{return String(v)}};for(const[name,stream]of[["log","stdout"],["info","stdout"],["warn","stderr"],["error","stderr"]])console[name]=(...values)=>send(stream,values.map(show).join(" ")+"\\n");window.alert=(m)=>send("stdout",String(m)+"\\n");window.onerror=(message,source,line)=>{send("error",message+(line?" (line "+line+")":""))};addEventListener("unhandledrejection",(event)=>send("error","Uncaught "+show(event.reason&&event.reason.message||event.reason)))})()</script>`;

type PreviewMessage = { sagePreview: true; type: "stdout" | "stderr" | "error"; text: string };

/**
 * Shows the learner's HTML and CSS. sandbox="allow-scripts" without allow-same-origin gives
 * it no access to the site, and no forms, pop-ups or navigation of the page around it.
 */
export function HtmlPreview({
  html,
  onOutput,
  onError,
}: {
  html: string;
  onOutput: (text: string, stream: "stdout" | "stderr") => void;
  onError: (text: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const output = useEffectEvent(onOutput);
  const error = useEffectEvent(onError);

  useEffect(() => {
    function listen(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      const message = event.data as PreviewMessage;
      if (message?.sagePreview !== true || typeof message.text !== "string") return;
      const text = message.text.slice(0, 2_000);
      if (message.type === "error") {
        error(text);
      } else if (message.type === "stdout" || message.type === "stderr") {
        output(text, message.type);
      }
    }
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);

  return (
    <iframe
      ref={frame}
      title="Preview of your page"
      sandbox="allow-scripts"
      srcDoc={withReporter(html)}
      className="h-80 w-full shrink-0 rounded-lg border bg-white lg:h-[55%]"
    />
  );
}

function withReporter(html: string) {
  // Keep a doctype first, or the page would show in quirks mode.
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)?.[0] ?? "";
  return doctype + REPORTER + html.slice(doctype.length);
}
