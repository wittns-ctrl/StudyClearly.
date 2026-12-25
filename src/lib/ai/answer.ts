import "server-only";
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import type { Preferences } from "@/lib/preferences";
import type { QuickFixId } from "@/lib/quick-fixes";
import { defaultLink, linksFor } from "@/lib/trusted-links";
import { SUMMARY_QUESTION } from "@/lib/upload-rules";
import type { Attachment } from "@/lib/uploads";
import { gemini } from "./gemini";
import { mistral } from "./mistral";
import { BlockedError, ProviderError, type ChatMessage, type FilePart } from "./provider";
import { firstToAnswer } from "./race";
import {
  BASE_PROMPT,
  BLOCKED_CATEGORIES,
  CODE_ERROR_PROMPT,
  earlierFileNote,
  filePrompt,
  isComplex,
  LEVEL_PROMPTS,
  MODELS,
  outsideSubjectReply,
  PROVIDER,
  QUICK_FIX_PROMPTS,
  REFUSAL,
  SCREEN_WHILE_ANSWERING,
  SELF_HARM_REPLY,
  STYLE_PROMPTS,
  summaryPrompt,
  SUBJECT_MARKER,
  SUBJECT_REMINDER,
  SUBJECT_SCOPES,
  subjectPrompt,
} from "./settings";

export type AnswerRequest = {
  category: CategoryId;
  preferences: Preferences;
  /** The conversation. It ends with the question, or with the answer to rewrite. */
  history: HistoryItem[];
  quickFix: QuickFixId | null;
  /** True when the history came from the browser, so all of it must be screened. */
  fromBrowser: boolean;
  /** The file attached to the latest question, if it still exists. */
  attachment?: Attachment | null;
};

export type HistoryItem = {
  role: "user" | "assistant";
  content: string;
  quickFix?: QuickFixId | null;
  /** For questions: "code_error" when it asks to explain an error from the code canvas. */
  kind?: "code_error" | null;
  /** For questions: the name of a file that was attached. */
  attachmentName?: string | null;
};

export type Answer = { content: string; links: string[] };

export const provider = { gemini, mistral }[PROVIDER];

const LINKS_MARKER = "[[LINKS:";
const MAX_LINKS = 3;
const MAX_OUTSIDE_REPLY_LENGTH = 500;
// Busy services sometimes stop halfway through an answer.
const MAX_ATTEMPTS = 2;
const MAX_HISTORY_LENGTH = 12_000;

type Listener = {
  text: (text: string) => void;
  /** The text so far was cut off, and the answer is being written again. */
  restart: () => void;
};

/** Writes an answer, passing on text as it arrives. Throws ProviderError on failure. */
export async function writeAnswer(request: AnswerRequest, on: Listener): Promise<Answer> {
  const history = usableHistory(request.history);
  const question = history.findLast(({ role }) => role === "user")?.content ?? "";
  const attachment = request.quickFix ? null : request.attachment;
  const unscreened = request.fromBrowser
    ? history.map(({ content }) => content)
    : request.quickFix
      ? []
      : [question];
  // A Word file arrives as text, so it is screened as text.
  if (attachment?.kind === "word") unscreened.push(attachment.text);
  const files = attachment ? filesOf(attachment) : [];
  // Fixing code is complex work.
  const isCodeError = !request.quickFix && history.at(-1)?.kind === "code_error";
  const complex =
    isCodeError || isComplex(question, request.category, request.preferences.educationLevel);
  const models = files.length > 0 ? MODELS.files : complex ? MODELS.complex : MODELS.normal;
  const messages = buildMessages({ ...request, history, attachment });

  const cancel = new AbortController();
  const held = new HeldBack(on);
  const startWriting = () => write(models, messages, request.category, held, cancel.signal);

  const screening = screen(unscreened, files);
  const early = SCREEN_WHILE_ANSWERING ? startWriting() : null;
  // A failure is dealt with below, once the screening has finished.
  early?.catch(() => {});

  let refusal: string | null;
  try {
    refusal = await screening;
  } catch (error) {
    cancel.abort();
    throw error;
  }
  if (refusal) {
    cancel.abort();
    on.text(refusal);
    return { content: refusal, links: [] };
  }
  held.release();
  return early ?? startWriting();
}

/** Returns the reply to give instead of an answer, or null if the texts and files are fine. */
export async function screen(texts: string[], files: FilePart[] = []): Promise<string | null> {
  const checks = [
    ...(texts.length > 0
      ? [
          firstToAnswer(MODELS.moderation, (model, signal) =>
            provider.moderate(model, texts, signal),
          ),
        ]
      : []),
    ...(files.length > 0
      ? [
          firstToAnswer(MODELS.fileModeration, (model, signal) =>
            provider.moderateFiles(model, files, signal),
          ),
        ]
      : []),
  ];
  if (checks.length === 0) return null;
  const flagged = new Set((await Promise.all(checks)).flatMap((names) => [...names]));
  if (!BLOCKED_CATEGORIES.some((name) => flagged.has(name))) return null;
  return flagged.has("selfharm") ? SELF_HARM_REPLY : REFUSAL;
}

async function write(
  models: string[],
  messages: ChatMessage[],
  category: CategoryId,
  on: Listener,
  cancel: AbortSignal,
): Promise<Answer> {
  for (let attempt = 1; ; attempt += 1) {
    const reply = new Reply(on.text);
    try {
      const { firstText, rest } = await firstToAnswer(models, async (model, signal) => {
        cancel.throwIfAborted();
        const stream = provider.streamChat(model, messages, AbortSignal.any([signal, cancel]));
        const first = await stream.next();
        cancel.throwIfAborted();
        if (first.done) throw new ProviderError(`${model} returned an empty answer`);
        return { firstText: first.value, rest: stream };
      });
      reply.add(firstText);
      for await (const text of rest) reply.add(text);
      return reply.finish(category);
    } catch (error) {
      cancel.throwIfAborted();
      if (error instanceof BlockedError && !reply.started) {
        on.text(REFUSAL);
        return { content: REFUSAL, links: [] };
      }
      if (!(error instanceof ProviderError) || attempt === MAX_ATTEMPTS) throw error;
      console.warn("Writing the answer again:", error.message);
      if (reply.started) on.restart();
    }
  }
}

/** Keeps text from the learner until the question has passed the screening. */
class HeldBack implements Listener {
  private waiting = "";
  private released = false;

  constructor(private readonly on: Listener) {}

  text = (text: string) => {
    if (this.released) this.on.text(text);
    else this.waiting += text;
  };

  restart = () => {
    if (this.released) this.on.restart();
    else this.waiting = "";
  };

  release() {
    this.released = true;
    if (this.waiting) this.on.text(this.waiting);
  }
}

/**
 * Leaves out earlier questions that were refused or never answered, so they
 * do not reach a chat model or cause later questions to be refused.
 */
function usableHistory(history: HistoryItem[]): HistoryItem[] {
  const isRefusal = (item: HistoryItem) =>
    item.content === REFUSAL || item.content === SELF_HARM_REPLY;
  const usable: HistoryItem[] = [];
  history.forEach((item, index) => {
    if (item.role === "assistant") {
      if (usable.length > 0 && !isRefusal(item)) usable.push(item);
      return;
    }
    const next = history[index + 1];
    const isLast = next === undefined;
    if (isLast || (next.role === "assistant" && !isRefusal(next))) usable.push(item);
  });
  return usable;
}

/** Photos and PDFs go to the model as files; Word files are sent as text. */
export function filesOf(attachment: Attachment): FilePart[] {
  if (attachment.kind === "image")
    return [{ mimeType: attachment.mimeType, data: attachment.data }];
  if (attachment.kind === "pdf") return [{ mimeType: "application/pdf", data: attachment.data }];
  return [];
}

/** The latest question, with its file and the notes the model needs about it. */
function withAttachment(question: string, attachment: Attachment): string {
  const parts = [
    question,
    filePrompt(attachment.name, attachment.kind === "pdf" ? attachment.pagesLeftOut : 0),
    ...(question.startsWith(SUMMARY_QUESTION) ? [summaryPrompt] : []),
  ];
  if (attachment.kind === "word") {
    parts.unshift(
      `Text of the attached Word file "${attachment.name}":\n"""\n${attachment.text}\n"""`,
    );
  }
  return parts.join("\n\n");
}

function buildMessages({
  category,
  preferences,
  history,
  quickFix,
  attachment,
}: AnswerRequest): ChatMessage[] {
  const label = CATEGORIES.find(({ id }) => id === category)?.label;
  const styles = preferences.learningStyles.map((style) => `- ${STYLE_PROMPTS[style]}`);
  const links = linksFor(category).map(
    ({ title, about }, index) => `${index + 1}. ${title}: ${about}`,
  );
  // A quick fix rewrites an answer that was already within the subject. An error to
  // explain comes from code the AI wrote in this chat, and gets its own instructions.
  const isCodeError = !quickFix && history.at(-1)?.kind === "code_error";
  const sortsQuestion = category !== "general" && !quickFix && !isCodeError;
  const subject =
    category === "general"
      ? "Subject: any."
      : sortsQuestion
        ? subjectPrompt(label ?? "", SUBJECT_SCOPES[category])
        : `Subject: ${label}.`;
  const system = [
    BASE_PROMPT,
    subject,
    `Learner's level: ${LEVEL_PROMPTS[preferences.educationLevel ?? "not_sure"]}`,
    ...(styles.length > 0 ? [`How the learner likes explanations:\n${styles.join("\n")}`] : []),
    `Further reading: end every answer with one last line in exactly this form, using 1 to 3 numbers from the list below that best fit the topic:
${LINKS_MARKER} 1, 2]]
If you refused the request or it was outside the subject, write ${LINKS_MARKER} none]] instead. Never mention this line or the list.
${links.join("\n")}`,
  ].join("\n\n");

  return [
    { role: "system", content: system },
    ...recent(history).flatMap(
      ({ role, content, quickFix: fix, attachmentName }, index, kept): ChatMessage[] => {
        const isLast = index === kept.length - 1;
        let text = content;
        if (isLast && attachment) text = withAttachment(text, attachment);
        else if (attachmentName) text = `${earlierFileNote(attachmentName)}\n\n${text}`;
        if (isLast && sortsQuestion) text = `${text}\n\n${SUBJECT_REMINDER}`;
        else if (isLast && isCodeError) text = `${text}\n\n${CODE_ERROR_PROMPT}`;
        return [
          // Show the model which request led to each rewritten answer.
          ...(fix ? [{ role: "user" as const, content: QUICK_FIX_PROMPTS[fix] }] : []),
          {
            role,
            content: text,
            ...(isLast && attachment ? { files: filesOf(attachment) } : {}),
          },
        ];
      },
    ),
    ...(quickFix ? [{ role: "user" as const, content: QUICK_FIX_PROMPTS[quickFix] }] : []),
  ];
}

/** The latest messages that fit, starting with one from the learner. */
function recent(history: AnswerRequest["history"]) {
  let length = 0;
  let start = history.length;
  while (start > 0) {
    length += history[start - 1].content.length;
    if (length > MAX_HISTORY_LENGTH && start < history.length) break;
    start -= 1;
  }
  const kept = history.slice(start);
  const firstQuestion = kept.findIndex(({ role }) => role === "user");
  return firstQuestion > 0 ? kept.slice(firstQuestion) : kept;
}

/** Collects a reply and hides the subject and links lines from the learner. */
class Reply {
  private full = "";
  private sent = 0;
  /** Where the visible text begins. Null until the subject line, if any, is complete. */
  private start: number | null = null;
  private isOutside = false;

  constructor(private readonly onText: (text: string) => void) {}

  get started() {
    return this.start !== null && this.sent > this.start;
  }

  add(text: string) {
    this.full += text;
    if (this.start === null) this.readSubject();
    // An outside reply is checked before any of it is shown.
    if (this.start === null || this.isOutside) return;
    const marker = this.full.indexOf(LINKS_MARKER);
    // Hold back the end, in case the marker has only partly arrived.
    this.send(marker >= 0 ? marker : this.full.length - LINKS_MARKER.length);
  }

  finish(category: CategoryId): Answer {
    const start = this.start ?? 0;
    const marker = this.full.indexOf(LINKS_MARKER);
    const end = marker >= 0 ? marker : this.full.length;
    const content = this.full.slice(start, end).trim();
    if (this.start === null || !content) {
      throw new ProviderError("The model returned an empty answer");
    }
    if (this.isOutside) {
      const label = CATEGORIES.find(({ id }) => id === category)?.label ?? "";
      const reply =
        content.length > MAX_OUTSIDE_REPLY_LENGTH ? outsideSubjectReply(label) : content;
      this.onText(reply);
      return { content: reply, links: [] };
    }
    this.send(end);
    const links =
      marker >= 0 ? pickLinks(this.full.slice(marker), category) : [defaultLink(category)];
    return { content, links };
  }

  private readSubject() {
    const text = this.full.trimStart();
    // Wait while this could still be the marker.
    if (SUBJECT_MARKER.startsWith(text)) return;
    let start = this.full.length - text.length;
    if (text.startsWith(SUBJECT_MARKER)) {
      const end = text.indexOf("]]");
      if (end < 0) return;
      this.isOutside = /\bout\s*$/i.test(text.slice(0, end));
      const rest = text.slice(end + 2);
      // Also wait for the blank lines after it.
      if (!rest.trim()) return;
      start = this.full.length - rest.trimStart().length;
    }
    this.start = start;
    this.sent = start;
  }

  private send(end: number) {
    if (end <= this.sent) return;
    this.onText(this.full.slice(this.sent, end));
    this.sent = end;
  }
}

/** Turns the model's numbers into approved addresses. Unknown numbers are ignored. */
function pickLinks(line: string, category: CategoryId): string[] {
  if (/none/i.test(line)) return [];
  const approved = linksFor(category);
  const numbers = new Set((line.match(/\d+/g) ?? []).map(Number));
  const urls = [...numbers].flatMap((number) => approved[number - 1]?.url ?? []);
  return urls.length > 0 ? urls.slice(0, MAX_LINKS) : [defaultLink(category)];
}
