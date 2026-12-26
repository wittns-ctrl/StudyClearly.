import { describe, expect, it } from "vitest";
import { findRelation, lastFourWeeks, namePeople } from "./family";

describe("the parent view", () => {
  it("names the people who see the progress", () => {
    expect(namePeople([])).toBe("");
    expect(namePeople(["mother"])).toBe("Your mother");
    expect(namePeople(["mother", "father"])).toBe("Your mother and your father");
    expect(namePeople(["mother", "guardian", "old_id"])).toBe(
      "Your mother, your guardian and someone in your family",
    );
  });

  it("accepts only the listed relations", () => {
    expect(findRelation("father")?.label).toBe("Father");
    for (const id of ["Father", "", null, "toString"]) expect(findRelation(id)).toBeUndefined();
  });

  it("shows four weeks that end today", () => {
    const days = lastFourWeeks(["2027-01-17", "2026-12-21", "2026-12-20"], "2027-01-17");
    expect(days).toHaveLength(28);
    expect(days[0]).toEqual({ day: "2026-12-21", isStudied: true });
    expect(days[27]).toEqual({ day: "2027-01-17", isStudied: true });
    expect(days.filter(({ isStudied }) => isStudied)).toHaveLength(2);
  });
});
