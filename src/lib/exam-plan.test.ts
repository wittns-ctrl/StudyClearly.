import { describe, expect, it } from "vitest";
import { checkPlan, planDays, readTopicNames, type PlanInput, type PlanTopic } from "./exam-plan";

const TODAY = "2027-03-01"; // a Monday
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const plan = (change = {}) => ({
  examOn: "2027-03-15",
  minutes: 30,
  weekdays: EVERY_DAY,
  ...change,
});
let ids = 0;
const topic = (change: Partial<PlanTopic> = {}): PlanTopic => ({
  id: (ids += 1),
  name: `Topic ${ids}`,
  category: "sciences",
  level: "new",
  quizScore: null,
  cards: 0,
  cardsKnown: 0,
  cardsDue: 0,
  goodDays: 0,
  lastStudied: null,
  quizId: null,
  quizTakenOn: null,
  sessions: 0,
  isLearned: false,
  lastDone: null,
  ...change,
});
const weak = (change = {}) =>
  topic({ level: "learning", quizScore: 40, quizId: "q", lastStudied: "2027-02-20", ...change });
const strong = (change = {}) =>
  topic({ level: "strong", quizScore: 100, quizId: "q", lastStudied: "2027-02-20", ...change });

describe("planDays", () => {
  it("puts weak topics first and strong ones last", () => {
    const list = [strong(), topic(), weak()];
    const { days } = planDays(plan({ minutes: 60 }), list, TODAY);
    expect(days[0].steps.map(({ topicId }) => topicId)).toEqual([
      list[2].id,
      list[1].id,
      list[0].id,
    ]);
  });

  it("learns a new topic once, then practises it with longer and longer waits", () => {
    const { days } = planDays(plan({ examOn: "2027-03-31" }), [topic()], TODAY);
    expect(days.map(({ steps }) => steps[0].kind)).toEqual([
      "learn",
      ...days.slice(1).map(() => "practise"),
    ]);
    expect(days.map(({ day }) => day.slice(5))).toEqual([
      "03-01",
      "03-02",
      "03-04",
      "03-08",
      "03-15",
      "03-27",
      "03-29",
    ]);
  });

  it("goes straight to practice when there is a quiz, or it was learned already", () => {
    const list = [
      topic({ quizId: "q" }),
      topic({ isLearned: true, sessions: 1, lastDone: "2027-02-25" }),
    ];
    const { days } = planDays(plan(), list, TODAY);
    expect(days[0].steps.map(({ kind }) => kind)).toEqual(["practise", "practise"]);
  });

  it("keeps to the free time and the chosen days, and stops before the exam", () => {
    const list = Array.from({ length: 12 }, () => topic());
    const { days } = planDays(plan({ minutes: 45, weekdays: [1, 3, 6] }), list, TODAY);
    for (const { day, steps } of days) {
      expect([1, 3, 6]).toContain(new Date(day).getUTCDay());
      expect(steps.reduce((sum, { minutes }) => sum + minutes, 0)).toBeLessThanOrEqual(45);
      expect(new Set(steps.map(({ topicId }) => topicId)).size).toBe(steps.length);
      expect(day < "2027-03-15").toBe(true);
    }
  });

  it("gives every topic a turn before coming back to one", () => {
    const list = Array.from({ length: 10 }, () => topic());
    const { days, uncovered } = planDays(plan({ minutes: 20 }), list, TODAY);
    const first = days.slice(0, 10).map(({ steps }) => steps[0].topicId);
    expect(new Set(first).size).toBe(10);
    expect(uncovered).toEqual([]);
  });

  it("moves the work of a missed day to the days left, without dropping a topic", () => {
    const list = [topic(), topic(), topic()];
    const before = planDays(plan({ minutes: 20 }), list, TODAY).days;
    // Nothing was done today, so tomorrow starts with the same step.
    const after = planDays(plan({ minutes: 20 }), list, "2027-03-02").days;
    expect(after[0].steps).toEqual(before[0].steps);
    const covered = new Set(after.flatMap(({ steps }) => steps.map(({ topicId }) => topicId)));
    expect(covered.size).toBe(3);
  });

  it("counts on today's tasks when it plans tomorrow", () => {
    const list = [topic(), topic()];
    const [today] = planDays(plan({ minutes: 20 }), list, TODAY).days;
    const { days } = planDays(plan({ minutes: 20 }), list, "2027-03-02", today.steps);
    expect(days[0].steps).toEqual([{ topicId: list[1].id, kind: "learn", minutes: 20 }]);
  });

  it("brings strong topics back before the exam, and not too often", () => {
    const { days } = planDays(plan(), [strong({ lastStudied: TODAY })], "2027-03-02");
    expect(days.map(({ day }) => day.slice(5))).toEqual(["03-08", "03-12", "03-14"]);
  });

  it("says which topics do not fit, and handles an exam that is here", () => {
    const list = Array.from({ length: 5 }, () => topic());
    expect(
      planDays(plan({ examOn: "2027-03-03", minutes: 20 }), list, TODAY).uncovered,
    ).toHaveLength(3);
    expect(planDays(plan({ examOn: TODAY }), list, TODAY).days).toEqual([]);
  });
});

it("reads topics one on each line, without bullets or repeats", () => {
  expect(readTopicNames("- Light\n2.  Sound   waves\n\nlight\n• Loi d'Ohm; pH\n3D shapes")).toEqual(
    ["Light", "Sound waves", "Loi d'Ohm", "pH", "3D shapes"],
  );
});

describe("checkPlan", () => {
  const input: PlanInput = {
    name: " Biology  exam ",
    category: "sciences",
    examOn: "2027-03-15",
    minutes: 30,
    weekdays: [1, 1, 5],
    topicIds: [4],
    newTopics: "Light",
  };
  const error = (change: object) => {
    const result = checkPlan({ ...input, ...change } as PlanInput, TODAY);
    return "error" in result ? result.error : null;
  };

  it("tidies a good plan", () => {
    expect(checkPlan(input, TODAY)).toMatchObject({
      name: "Biology exam",
      weekdays: [1, 5],
      newTopics: ["Light"],
    });
  });

  it("explains what is missing or wrong", () => {
    expect(error({ name: " " })).toMatch(/name/);
    expect(error({ examOn: "" })).toMatch(/date/);
    expect(error({ examOn: "2027-13-40" })).toMatch(/date/);
    expect(error({ examOn: TODAY })).toMatch(/after today/);
    expect(error({ examOn: "2029-01-01" })).toMatch(/year/);
    expect(error({ topicIds: [], newTopics: "\n" })).toMatch(/topic/);
    expect(error({ newTopics: Array.from({ length: 30 }, (_, i) => `T${i}`).join("\n") })).toMatch(
      /30/,
    );
    expect(error({ newTopics: "x".repeat(81) })).toMatch(/under 80/);
    expect(error({ weekdays: [9] })).toMatch(/day/);
    expect(error({ minutes: 500 })).toMatch(/time/);
  });

  it("does not trust the types a browser sends", () => {
    expect(error({ name: 5, weekdays: "x", topicIds: null })).toMatch(/name/);
    expect(checkPlan(null as unknown as PlanInput, TODAY)).toHaveProperty("error");
    expect(error({ topicIds: ["4; drop"], newTopics: 7 })).toMatch(/topic/);
  });
});
