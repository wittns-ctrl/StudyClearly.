import { findCategory } from "@/lib/categories";
import type { Message } from "@/lib/chats";
import { CODE_ERROR_HEADING } from "@/lib/code-errors";
import { findKind, type EssayText } from "@/lib/essay";
import type { OpenPlan } from "@/lib/exam-plans";
import { addDays } from "@/lib/progress";
import { noteMarkdown, titleFrom, type NoteText } from "@/lib/note";
import { answerLabel } from "@/lib/quick-fixes";
import { rightAnswer, type Quiz } from "@/lib/quiz";
import { findLinks } from "@/lib/trusted-links";
import { cleanName } from "./request";
import { heading, paragraph, readMarkdown, text, type Block, type Inline } from "./blocks";

/** A file for a learner, before it is made into a PDF or a Word file. */
export type StudyFile = {
  title: string;
  /** Under the title: the subject and the date. */
  about: string;
  blocks: Block[];
  /** The learner wrote it themselves, so the page says nothing about AI. */
  own?: boolean;
};

const MAX_TITLE = 90;
const WRITING_LINES = 3;

const longDay = (day: string) =>
  new Date(day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const about = (category: string, day: string, ...more: string[]) =>
  [findCategory(category)?.label ?? "General", ...more, longDay(day)].join(" · ");

function shorten(value: string): string {
  const line = value.trim().split("\n")[0].trim();
  return line.length > MAX_TITLE ? `${line.slice(0, MAX_TITLE - 1).trimEnd()}…` : line;
}

const links = (urls: string[]): Block[] => {
  const found = findLinks([...new Set(urls)]);
  if (found.length === 0) return [];
  return [
    heading(3, "Learn more"),
    {
      t: "list",
      start: null,
      rtl: false,
      items: found.map(({ title, url }) => [
        { t: "text", c: [{ t: "link", v: title, href: url }], rtl: false },
      ]),
    },
  ];
};

/** The question an answer belongs to. A quick fix rewrites an earlier answer. */
function questionOf(messages: Message[], answer: Message): Message | undefined {
  let current: Message | undefined = answer;
  for (let steps = 0; current && steps < messages.length; steps += 1) {
    const { sourceId }: Message = current;
    current = messages.find(({ id }) => id === sourceId);
    if (current?.role === "user") return current;
  }
  return undefined;
}

/** What a note is called when an answer is saved in it: the question. */
export function answerTitle(messages: Message[], messageId: number): string | null {
  const answer = messages.find(({ id, role }) => id === messageId && role === "assistant");
  if (!answer) return null;
  const question = questionOf(messages, answer);
  return titleFrom(question && !question.kind ? question.content : answer.content);
}

type ChatPart = { title: string; category: string; messages: Message[]; day: string };

/** Null if there is no such answer. */
export function answerFile(chat: ChatPart, messageId: number): StudyFile | null {
  const answer = chat.messages.find(({ id, role }) => id === messageId && role === "assistant");
  if (!answer) return null;
  const question = questionOf(chat.messages, answer);
  const asked = question?.kind === "code_error" ? CODE_ERROR_HEADING : question?.content;
  const title = shorten(asked ?? chat.title);
  return {
    title,
    about: about(chat.category, chat.day),
    blocks: [
      // The title has the whole question, unless it is long.
      ...(question && question.content.trim() !== title ? [asQuestion(question)] : []),
      ...readMarkdown(answer.content),
      ...links(answer.links),
    ],
  };
}

export function chatFile(chat: ChatPart): StudyFile {
  return {
    title: chat.title,
    about: about(chat.category, chat.day),
    blocks: [
      ...chat.messages.flatMap((message): Block[] => {
        if (message.role === "user") return [asQuestion(message)];
        const label = answerLabel(message.quickFix, message.hint);
        return [
          ...(label ? [{ t: "small", v: label } as const] : []),
          ...readMarkdown(message.content),
        ];
      }),
      ...links(chat.messages.flatMap((message) => message.links)),
    ],
  };
}

export function noteFile(
  { title, content, category, links: urls }: NoteText & { links: string[] },
  day: string,
): StudyFile {
  return {
    title,
    about: about(category, day),
    blocks: [...readMarkdown(noteMarkdown(content)), ...links(urls)],
    // Only copies of answers have links.
    own: urls.length === 0,
  };
}

/** An essay is plain text, so signs in it are left as they are. */
export function essayFile(
  { kind, question, draft }: Pick<EssayText, "kind" | "question" | "draft">,
  day: string,
): StudyFile {
  const title = shorten(question);
  return {
    title,
    about: [findKind(kind)?.label, longDay(day)].join(" · "),
    blocks: [
      ...(title === question.trim() ? [] : [{ t: "small", v: question } as const]),
      ...draft
        .split("\n")
        .filter((line) => line.trim())
        .map((line) => paragraph(line.trim())),
    ],
    own: true,
  };
}

/** Questions are plain text on the site, except for the code of "Explain my error". */
const asQuestion = ({ content, kind, attachment }: Message): Block => ({
  t: "question",
  blocks: [
    ...(attachment ? [{ t: "small", v: `File: ${attachment.name}` } as const] : []),
    ...(kind === "code_error"
      ? readMarkdown(content)
      : content
          .trim()
          .split(/\n+/)
          .map((line) => paragraph(line))),
  ],
});

/** Puts something in front of a text, on the same line when it starts with words. */
function lead(start: Inline, blocks: Block[]): Block[] {
  const [first, ...rest] = blocks;
  return first?.t === "text"
    ? [{ ...first, c: [start, ...first.c] }, ...rest]
    : [{ t: "text", c: [start], rtl: false }, ...blocks];
}

const bold = (v: string): Inline => ({ t: "text", v, b: true });

export function quizFile(
  { topic, questions }: Pick<Quiz, "topic" | "questions">,
  category: string | null,
  day: string,
  withAnswers: boolean,
): StudyFile {
  return {
    title: `Quiz: ${topic}`,
    about: category ? about(category, day) : longDay(day),
    blocks: [
      ...questions.flatMap((question, index): Block[] => [
        ...lead(bold(`${index + 1}. `), readMarkdown(question.question)),
        question.type === "choice"
          ? { t: "choices", items: question.choices.map(readMarkdown) }
          : { t: "lines", count: WRITING_LINES },
      ]),
      ...(withAnswers
        ? [
            { t: "page" } as const,
            heading(1, "Answers"),
            ...questions.flatMap((question, index): Block[] => {
              const letter = question.type === "choice" ? `${"ABCD"[question.answer]}. ` : "";
              return [
                ...lead(bold(`${index + 1}. ${letter}`), readMarkdown(rightAnswer(question))),
                ...readMarkdown(question.explanation),
              ];
            }),
          ]
        : []),
    ],
  };
}

const LEVELS = { new: "New", learning: "Learning", strong: "Strong" };

export function planFile({ plan, topics, tasks, upcoming }: OpenPlan, day: string): StudyFile {
  const names = new Map(topics.map(({ id, name }) => [id, name]));
  const step = ({ topicId, kind, minutes }: OpenPlan["tasks"][number]) =>
    `${kind === "learn" ? "Learn" : "Practise"}: ${names.get(topicId)} (${minutes} min)`;
  const days = [
    { day, steps: tasks },
    ...upcoming.map((next) => ({
      day: next.day,
      steps: next.steps.map((each) => ({ ...each, id: 0, done: false })),
    })),
  ].filter(({ steps }) => steps.length > 0);
  const row = (...cells: string[]) => cells.map((cell) => [text(cell)]);
  const table = (head: string[], rows: Inline[][][]): Block => ({
    t: "table",
    align: head.map(() => "left"),
    head: row(...head),
    rows,
    rtl: false,
  });
  return {
    title: plan.name,
    about: about(plan.category, day, `Exam on ${longDay(plan.examOn)}`).replace(
      / · ([^·]*)$/,
      " · Made on $1",
    ),
    blocks: [
      heading(2, "Study days"),
      ...(days.length > 0
        ? [
            table(
              ["Day", "What to study"],
              days.map(({ day: date, steps }) => [
                [text(weekday(date, day))],
                steps.flatMap((each, index): Inline[] => [
                  ...(index > 0 ? [{ t: "break" } as const] : []),
                  { t: "text", v: step(each), s: each.done },
                ]),
              ]),
            ),
          ]
        : [paragraph("There are no study days left.")]),
      { t: "small", v: "The plan adjusts to what you know. Open Sage to see the newest one." },
      heading(2, "Topics"),
      table(
        ["Topic", "Where you are"],
        topics.map(({ name, level }) => row(name, LEVELS[level])),
      ),
    ],
  };
}

function weekday(date: string, today: string) {
  const label = new Date(date).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  if (date === today) return `Today, ${label}`;
  return date === addDays(today, 1) ? `Tomorrow, ${label}` : label;
}

/** A clear name that works on every device, such as "Sage - Water cycle.pdf". */
export function fileName(title: string, ending: "pdf" | "docx" | "csv", note = ""): string {
  return `Sage - ${cleanName(title)}${note && ` (${note})`}.${ending}`;
}
