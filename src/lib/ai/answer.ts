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
import { firstToAnswer, QUICK_BACKUP_MS } from "./race";
import {
  BASE_PROMPT,
  BLOCKED_CATEGORIES,
  CODE_ERROR_PROMPT,
  earlierFileNote,
  filePrompt,
  HINT_REMINDER,
  hintPrompt,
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
  WORKING_MARKER,
} from "./settings";

export type AnswerRequest = {
  category: CategoryId;
  preferences: Preferences;
  /** The conversation. It ends with the question, or with the answer to rewrite. */
  history: HistoryItem[];
  quickFix: QuickFixId | null;
  /** The number of the hint to write instead of an answer; see hintToWrite. */
  hint: number | null;
  /** True when the history came from the browser, so all of it must be screened. */
  fromBrowser: boolean;
  /** The file attached to the latest question, for answering it or following a hint. */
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

export type Answer = {
  content: string;
  links: string[];
  /** Set if this is a hint, and not the answer. */
  hint: number | null;
};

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
  const { attachment } = request;
  const unscreened = request.fromBrowser
    ? history.map(({ content }) => content)
    : request.quickFix
      ? []
      : [question];
  const files = attachment ? filesOf(attachment) : [];
  // After a hint, the question and its file have been screened already.
  const isNew = !request.quickFix;
  // A Word file arrives as text, so it is screened as text.
  if (isNew && attachment?.kind === "word") unscreened.push(attachment.text);
  // Fixing code is complex work.
  const isCodeError = !request.quickFix && history.at(-1)?.kind === "code_error";
  const complex =
    isCodeError || isComplex(question, request.category, request.preferences.educationLevel);
  const models = files.length > 0 ? MODELS.files : complex ? MODELS.complex : MODELS.normal;
  const messages = buildMessages({ ...request, history, attachment });

  const cancel = new AbortController();
  const held = new HeldBack(on);
  const startWriting = () => write(models, messages, request, held, cancel.signal);

  const screening = screen(unscreened, isNew ? files : []);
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
    return { content: refusal, links: [], hint: null };
  }
  held.release();
  return early ?? startWriting();
}

/** Returns the reply to give instead of an answer, or null if the texts and files are fine. */
export async function screen(texts: string[], files: FilePart[] = []): Promise<string | null> {
  const checks = [
    ...(texts.length > 0
      ? [
          firstToAnswer(
            MODELS.moderation,
            (model, signal) => provider.moderate(model, texts, signal),
            QUICK_BACKUP_MS,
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
  { category, hint }: AnswerRequest,
  on: Listener,
  cancel: AbortSignal,
): Promise<Answer> {
  for (let attempt = 1; ; attempt += 1) {
    const reply = new Reply(on.text);
    try {
      const { firstText, rest } = await firstToAnswer(
        models,
        async (model, signal) => {
          cancel.throwIfAborted();
          const stream = provider.streamChat(model, messages, AbortSignal.any([signal, cancel]));
          const first = await stream.next();
          cancel.throwIfAborted();
          if (first.done) throw new ProviderError(`${model} returned an empty answer`);
          return { firstText: first.value, rest: stream };
        },
        // Reading a photo or a PDF takes longer.
        messages.some(({ files }) => files?.length) ? undefined : QUICK_BACKUP_MS,
      );
      reply.add(firstText);
      for await (const text of rest) reply.add(text);
      return reply.finish(category, hint);
    } catch (error) {
      cancel.throwIfAborted();
      if (error instanceof BlockedError && !reply.started) {
        on.text(REFUSAL);
        return { content: REFUSAL, links: [], hint: null };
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
  hint,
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
    ...(hint ? [hintPrompt(hint, Boolean(attachment))] : []),
    `Further reading: end every answer with one last line in exactly this form, using 1 to 3 numbers from the list below that best fit the topic:
${LINKS_MARKER} 1, 2]]
If you refused the request or it was outside the subject, write ${LINKS_MARKER} none]] instead.${
      hint ? ` After a hint, write ${LINKS_MARKER} hint]] instead.` : ""
    } Never mention this line or the list.
${links.join("\n")}`,
  ].join("\n\n");

  const kept = recent(history);
  // The file goes with its question, which comes before any hints about it.
  const withFile = attachment ? kept.findLastIndex(({ role }) => role === "user") : -1;
  return [
    { role: "system", content: system },
    ...kept.flatMap(({ role, content, quickFix: fix, attachmentName }, index): ChatMessage[] => {
      const isLast = index === kept.length - 1;
      let text = content;
      if (index === withFile) text = withAttachment(text, attachment!);
      else if (attachmentName) text = `${earlierFileNote(attachmentName)}\n\n${text}`;
      if (isLast && sortsQuestion) text = `${text}\n\n${SUBJECT_REMINDER}`;
      else if (isLast && isCodeError) text = `${text}\n\n${CODE_ERROR_PROMPT}`;
      if (isLast && hint && !quickFix) text = `${text}\n\n${HINT_REMINDER}`;
      return [
        // Show the model which request led to each rewritten answer.
        ...(fix ? [{ role: "user" as const, content: QUICK_FIX_PROMPTS[fix] }] : []),
        {
          role,
          content: text,
          ...(index === withFile ? { files: filesOf(attachment!) } : {}),
        },
      ];
    }),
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

/** Collects a reply and hides the subject, working and links lines from the learner. */
class Reply {
  private full = "";
  private sent = 0;
  /** Where the visible text begins. Null until the hidden lines, if any, are complete. */
  private start: number | null = null;
  private isOutside = false;

  constructor(private readonly onText: (text: string) => void) {}

  get started() {
    return this.start !== null && this.sent > this.start;
  }

  add(text: string) {
    this.full += text;
    if (this.start === null) this.readHidden();
    // An outside reply is checked before any of it is shown.
    if (this.start === null || this.isOutside) return;
    const marker = this.full.indexOf(LINKS_MARKER);
    // Hold back the end, in case the marker has only partly arrived.
    this.send(marker >= 0 ? marker : this.full.length - LINKS_MARKER.length);
  }

  finish(category: CategoryId, hint: number | null): Answer {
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
      return { content: reply, links: [], hint: null };
    }
    this.send(end);
    const line = marker >= 0 ? this.full.slice(marker) : "";
    // Only a refusal, or the learner's own right answer, is not a hint here. If the model
    // forgot the line it is one, so that the learner can always ask for the answer.
    if (hint && (/hint/i.test(line) || !/none|\d/i.test(line))) return { content, links: [], hint };
    const links = line ? pickLinks(line, category) : [defaultLink(category)];
    return { content, links, hint: null };
  }

  /** Finds where the visible text begins, after the hidden lines. */
  private readHidden() {
    let rest = this.full.trimStart();
    for (const marker of [SUBJECT_MARKER, WORKING_MARKER]) {
      // Wait while this could still be the marker.
      if (marker.startsWith(rest)) return;
      if (!rest.startsWith(marker)) continue;
      // Working can hold brackets of its own, so it ends only with its line.
      const end = marker === WORKING_MARKER ? rest.search(/\]\]\s*\n/) : rest.indexOf("]]");
      if (end < 0) return;
      if (marker === SUBJECT_MARKER) this.isOutside = /\bout\s*$/i.test(rest.slice(0, end));
      rest = rest.slice(end + 2).trimStart();
    }
    // Also wait for the blank lines after them.
    if (!rest) return;
    this.start = this.full.length - rest.length;
    this.sent = this.start;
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
