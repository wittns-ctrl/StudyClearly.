import { describe, expect, it } from "vitest";
import { lastWeek, levelHint, nextStep, streakLength, type TopicProgress } from "./progress";

const TODAY = "2027-03-02";
const days = (...list: string[]) => list.map((day) => ({ day, points: 3 }));
const topic = (change: Partial<TopicProgress>): TopicProgress => ({
  id: 1,
  name: "Light",
  category: "sciences",
  level: "learning",
  quizScore: 60,
  cards: 0,
  cardsKnown: 0,
  cardsDue: 0,
  goodDays: 0,
  lastStudied: "2027-03-01",
  quizId: "q1",
  quizTakenOn: "2027-03-01",
  ...change,
});

describe("streakLength", () => {
  it("counts days in a row, across a month", () => {
    expect(streakLength(days("2027-03-02", "2027-03-01", "2027-02-28"), TODAY)).toBe(3);
  });

  it("does not hurry the learner: today can still be empty", () => {
    expect(streakLength(days("2027-03-01", "2027-02-28"), TODAY)).toBe(2);
  });

  it("forgives one day off at a time, but not two", () => {
    expect(streakLength(days("2027-03-02", "2027-02-28", "2027-02-26"), TODAY)).toBe(3);
    expect(streakLength(days("2027-02-28"), TODAY)).toBe(1);
    expect(streakLength(days("2027-02-27"), TODAY)).toBe(0);
    expect(streakLength(days("2027-03-02", "2027-02-27"), TODAY)).toBe(1);
  });

  it("is 0 with no history", () => expect(streakLength([], TODAY)).toBe(0));
});

it("shows the last 7 days, with empty ones", () => {
  const week = lastWeek(days("2027-03-02", "2027-02-24", "2027-02-23"), TODAY);
  expect(week.map(({ day }) => day.slice(5))).toEqual([
    "02-24",
    "02-25",
    "02-26",
    "02-27",
    "02-28",
    "03-01",
    "03-02",
  ]);
  expect(week.map(({ points }) => points)).toEqual([3, 0, 0, 0, 0, 0, 3]);
});

describe("nextStep", () => {
  it("starts with cards that are due", () => {
    const topics = [topic({ cardsDue: 2 }), topic({ id: 2, name: "Sound", cardsDue: 5 })];
    expect(nextStep(topics, TODAY)).toEqual({ kind: "review", cards: 7 });
  });

  it("then the weakest topic, before one never tried", () => {
    const topics = [
      topic({ quizScore: 90 }),
      topic({ id: 2, name: "Sound", quizScore: 40, quizId: "q2" }),
      topic({ id: 3, level: "new", quizScore: null, quizId: "q3", quizTakenOn: null }),
    ];
    expect(nextStep(topics, TODAY)).toMatchObject({ quizId: "q2", again: true });
    expect(nextStep(topics.slice(2), TODAY)).toMatchObject({ quizId: "q3", again: false });
  });

  it("does not repeat a quiz on the same day, or push a strong topic", () => {
    const topics = [
      topic({ quizTakenOn: TODAY }),
      topic({ level: "strong" }),
      topic({ quizId: null }),
    ];
    expect(nextStep(topics, TODAY)).toEqual({ kind: "ask" });
    expect(nextStep([], TODAY)).toEqual({ kind: "ask" });
  });
});

it("says what would move a topic up", () => {
  expect(levelHint(topic({}))).toMatch(/80%/);
  expect(levelHint(topic({ quizScore: 100, goodDays: 1 }))).toMatch(/one more day/);
  expect(levelHint(topic({ quizScore: null, goodDays: 3, cards: 10, cardsKnown: 4 }))).toMatch(
    /4 of 10/,
  );
  expect(levelHint(topic({ quizScore: 90, goodDays: 2, cards: 3 }))).toMatch(/another look/);
  expect(levelHint(topic({ level: "new", quizId: null }))).toMatch(/cards/);
});
