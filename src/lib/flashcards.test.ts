import { describe, expect, it } from "vitest";
import { checkCard, nextReview, RATINGS, readAiCards, waitLabel } from "./flashcards";

const NEW = { intervalDays: 0, ease: 2.5 };

describe("nextReview", () => {
  const days = (card: typeof NEW) => RATINGS.map(({ id }) => nextReview(card, id).intervalDays);

  it("starts small, with Again today", () => {
    expect(days(NEW)).toEqual([0, 1, 2, 4]);
  });

  it("always waits longer for a better rating, and never less than before", () => {
    for (let intervalDays = 1; intervalDays <= 200; intervalDays += 1) {
      for (const ease of [1.3, 2, 2.5, 3]) {
        const [again, hard, good, easy] = days({ intervalDays, ease });
        expect(again).toBe(0);
        expect(hard).toBeGreaterThanOrEqual(intervalDays);
        expect(good === 365 || good > hard).toBe(true);
        expect(easy === 365 || easy > good).toBe(true);
      }
    }
  });

  it("grows when remembered: 2, 5, 13, 33 days", () => {
    const seen = [];
    let card = NEW;
    for (let step = 0; step < 4; step += 1) {
      card = nextReview(card, "good");
      seen.push(card.intervalDays);
    }
    expect(seen).toEqual([2, 5, 13, 33]);
  });

  it("starts again after a slip, and stays inside its limits", () => {
    let card = nextReview({ intervalDays: 33, ease: 2.5 }, "again");
    expect(card).toEqual({ intervalDays: 0, ease: 2.3 });
    for (let step = 0; step < 20; step += 1) card = nextReview(card, "again");
    expect(card.ease).toBe(1.3);
    for (let step = 0; step < 40; step += 1) card = nextReview(card, "easy");
    expect(card).toEqual({ intervalDays: 365, ease: 3 });
  });
});

it("names waits in few words", () => {
  expect([0, 1, 13, 14, 33, 60, 340, 365].map(waitLabel)).toEqual([
    "today",
    "1 day",
    "13 days",
    "2 weeks",
    "5 weeks",
    "2 months",
    "11 months",
    "1 year",
  ]);
});

describe("readAiCards", () => {
  const card = (n: number) => ({ front: `Question ${n}?`, back: `Answer ${n}` });
  const cards = [1, 2, 3, 4].map(card);

  it("leaves out bad and repeated cards", () => {
    const result = readAiCards({
      topic: "Light",
      cards: [...cards, card(1), { front: "x" }, null, { front: "y", back: "z".repeat(1001) }],
    });
    expect(result).toEqual({ topic: "Light", cards });
  });

  it("keeps at most 12", () => {
    expect(
      readAiCards({ topic: "a", cards: Array.from({ length: 20 }, (_, n) => card(n)) })?.cards,
    ).toHaveLength(12);
  });

  it("refuses too few cards, no topic, or something else", () => {
    expect(readAiCards({ topic: "a", cards: cards.slice(2) })).toBeNull();
    expect(readAiCards({ topic: "", cards })).toBeNull();
    expect(readAiCards({ topic: "a" })).toBeNull();
    expect(readAiCards(null)).toBeNull();
  });

  it("marks up bare formulas", () => {
    const result = readAiCards({
      topic: "a",
      cards: [{ front: "Area of a circle?", back: "\\pi r^2" }, ...cards],
    });
    expect(result?.cards[0].back).toBe("$\\pi r^2$");
  });
});

it("checks a card typed by the learner", () => {
  expect(checkCard(" a ", "b ")).toEqual({ front: "a", back: "b" });
  expect(checkCard("a", " ")).toHaveProperty("error");
  expect(checkCard("a", 5)).toHaveProperty("error");
  expect(checkCard("a".repeat(501), "b")).toHaveProperty("error");
});
