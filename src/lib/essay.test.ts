import { describe, expect, it } from "vitest";
import {
  canGetFeedback,
  countWords,
  findQuote,
  ideasFrom,
  MAX_DRAFT_LENGTH,
  NOT_A_DRAFT,
  readAiFeedback,
  readAiOrder,
  readAiPlan,
  readEssay,
} from "./essay";

describe("reading an essay", () => {
  const essay = { kind: "essay", question: " Why trees? ", draft: "Text\n", answers: ["Air"] };
  it("keeps the draft as it is", () => {
    expect(readEssay(essay)).toEqual({ ...essay, question: "Why trees?" });
  });
  it("refuses what does not fit", () => {
    expect(readEssay({ ...essay, kind: "poem" })).toBeNull();
    expect(readEssay({ ...essay, question: "  " })).toBeNull();
    expect(readEssay({ ...essay, draft: "a".repeat(MAX_DRAFT_LENGTH + 1) })).toBeNull();
    expect(readEssay({ ...essay, answers: Array(6).fill("a") })).toBeNull();
    expect(readEssay({ ...essay, answers: [1] })).toBeNull();
    expect(readEssay({ ...essay, answers: ["a".repeat(601)] })).toBeNull();
  });
  it("needs a few sentences for feedback", () => {
    expect(canGetFeedback("I like trees.")).toBe(false);
    expect(canGetFeedback("Trees give us air and shade. ".repeat(5))).toBe(true);
  });
  it("counts words, also without spaces", () => {
    expect(countWords("Trees don't talk, but they help.")).toBe(6);
    expect(countWords("我喜欢树木")).toBeGreaterThan(1);
    expect(countWords(" \n ")).toBe(0);
  });
});

describe("the plan", () => {
  it("takes each line as an idea", () => {
    expect(ideasFrom(["- shade\n\n2. clean air", "", "3 birds"])).toEqual([
      "shade",
      "clean air",
      "3 birds",
    ]);
    expect(ideasFrom(["a\n".repeat(30)])).toHaveLength(20);
  });
  it("needs 3 to 5 questions", () => {
    expect(readAiPlan({ questions: ["a", "b"] })).toBeNull();
    expect(readAiPlan({ questions: ["a", "b", " "] })).toBeNull();
    expect(readAiPlan({ questions: ["a", "b", "c", "d", "e", "f"] })).toHaveLength(5);
    expect(readAiPlan(["a"])).toBeNull();
  });
  it("holds only the learner's ideas, each once", () => {
    const parts = readAiOrder(
      {
        parts: [
          { name: "Introduction", ideas: [2, 9, "x"], tip: "How will you begin?" },
          { name: "Reason", ideas: [2, 1], tip: "Do you know an example?", text: "Extra" },
        ],
      },
      ["shade", "air", "birds"],
    );
    expect(parts).toEqual([
      { name: "Introduction", ideas: ["air"], tip: "How will you begin?" },
      { name: "Reason", ideas: ["shade"], tip: "Do you know an example?" },
      { name: "Not in the plan yet", ideas: ["birds"], tip: expect.any(String) },
    ]);
  });
  it("refuses a broken plan", () => {
    expect(readAiOrder({ parts: [{ name: "One", ideas: [1], tip: "a" }] }, ["a"])).toBeNull();
    expect(readAiOrder({ parts: [{ name: "One" }, { name: "Two" }] }, ["a"])).toBeNull();
  });
});

describe("finding a quote", () => {
  const draft = "Trees are “good” for us.\nThey  give shade, and he go home. Also gold.";
  const found = (quote: string) => {
    const place = findQuote(draft, quote);
    return place && draft.slice(place.start, place.end);
  };
  it("does not mind spaces, capitals and quotation marks", () => {
    expect(found('trees are "good" for us.')).toBe("Trees are “good” for us.");
    expect(found("they give shade")).toBe("They  give shade");
    expect(found('"us. They give"')).toBe("us.\nThey  give");
    expect(found("…he go home…")).toBe("he go home");
  });
  it("finds whole words only", () => {
    expect(found("go")).toBe("go");
    expect(findQuote("gold", "go")).toBeNull();
    expect(findQuote("Il a été là", "été")).toEqual({ start: 5, end: 8 });
  });
  it("finds nothing that is not there", () => {
    expect(found("he goes home")).toBeNull();
    expect(found("  ")).toBeNull();
    expect(found("(.*)")).toBeNull();
  });
});

describe("the feedback", () => {
  const draft = "Trees are good for us because they give clean air. He go to the forest every day.";
  const point = {
    quote: "Trees are good for us",
    title: "Say why",
    why: "The reader wants a reason.",
    ask: "What happens without them?",
    example: "Football is fun, because you play it with friends.",
  };
  const reply = {
    attempt: true,
    better: ["You added a reason."],
    strengths: [{ quote: "clean air", note: "A clear reason." }],
    points: [point],
    language: [{ quote: "He go", rule: "The verb must match the person." }],
  };
  it("passes good feedback on", () => {
    const { better, strengths, points, language } = reply;
    expect(readAiFeedback(reply, draft)).toEqual({ better, strengths, points, language });
  });
  it("drops invented quotes", () => {
    const read = readAiFeedback(
      {
        ...reply,
        points: [{ ...point, quote: "Trees are bad" }],
        language: [{ quote: "They goes", rule: "A rule." }],
      },
      draft,
    );
    expect(read).toMatchObject({ points: [{ quote: null, title: "Say why" }], language: [] });
  });
  it("drops an example that rewrites the draft", () => {
    const example = "Trees are good for us, because they give shade to animals.";
    expect(readAiFeedback({ ...reply, points: [{ ...point, example }] }, draft)).toMatchObject({
      points: [{ example: null }],
    });
  });
  it("keeps to three points", () => {
    const read = readAiFeedback({ ...reply, points: Array(5).fill(point) }, draft);
    expect(read).toHaveProperty("points.length", 3);
  });
  it("knows a text that is not a draft, and a useless reply", () => {
    expect(readAiFeedback({ attempt: false }, draft)).toBe(NOT_A_DRAFT);
    expect(readAiFeedback({ ...reply, points: [] }, draft)).toBeNull();
    expect(readAiFeedback({ ...reply, points: [{ title: "Only this" }] }, draft)).toBeNull();
    expect(readAiFeedback("text", draft)).toBeNull();
  });
});
