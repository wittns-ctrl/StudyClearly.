import { describe, expect, it } from "vitest";
import { readAccess } from "./age";
import { cleanName, hasContactDetails, nameProblem } from "./shared-text";

const NOW = Date.parse("2027-01-01T00:00:00Z");
const read = (access: unknown) => readAccess({ provider: "email", access }, NOW);
const LATER = "2027-06-01T00:00:00+00:00";

describe("whether an account may be used", () => {
  it("asks for the age first", () => {
    for (const metadata of [undefined, null, {}, { access: null }, { access: { age: "12" } }]) {
      expect(readAccess(metadata, NOW)).toEqual({ state: "choose", ageGroup: null });
    }
  });
  it("lets learners in from 16, and from 13 with a parent's yes", () => {
    expect(read({ age: "adult", until: LATER, ok: true }).state).toBe("ready");
    expect(read({ age: "13_15", until: LATER, ok: true }).state).toBe("ready");
    expect(read({ age: "13_15", until: LATER, ok: false }).state).toBe("ask_parent");
    expect(read({ age: "13_15", until: LATER, ok: "true" }).state).toBe("ask_parent");
  });
  it("asks again after a year, or without a date", () => {
    expect(read({ age: "16_17", until: "2026-12-31T00:00:00", ok: true }).state).toBe("choose");
    expect(read({ age: "16_17", ok: true }).state).toBe("choose");
  });
  it("never lets a child under 13 in", () => {
    expect(read({ age: "under_13", until: "2020-01-01", ok: true }).state).toBe("too_young");
  });
});

describe("what learners show to each other", () => {
  it("finds ways to reach someone", () => {
    for (const text of [
      "write to ann@mail.com",
      "call 0788 123 456",
      "+250 788-123-456",
      "see https://x.y",
      "my page is ann.me",
      "www.chat",
    ]) {
      expect(hasContactDetails(text), text).toBe(true);
    }
  });
  it("leaves study texts alone", () => {
    for (const text of [
      "x = 0.000000123 and y = 1000000000",
      "Speed of light: 299 792 458 m/s",
      "In 1994 and 2003",
      "Water boils at 100. Then it turns to gas.",
      "user@Override",
      "list.me()",
      "3.14159265358979",
    ]) {
      expect(hasContactDetails(text), text).toBe(false);
    }
  });
  it("accepts names from everywhere", () => {
    for (const name of ["Amina", "Jean-Paul", "O’Neil", "Zoë 2", "明", "Uwase K."]) {
      expect(nameProblem(name), name).toBeNull();
    }
    expect(cleanName("  Jean   Paul ")).toBe("Jean Paul");
  });
  it("refuses other things", () => {
    for (const name of [
      "",
      "  ",
      "a".repeat(31),
      "0788123456",
      "ann@mail.com",
      "<b>",
      "123",
      "Al20099",
    ]) {
      expect(nameProblem(name), name).not.toBeNull();
    }
  });
});
