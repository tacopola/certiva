import { describe, expect, it } from "vitest";
import { tiersDueForDays } from "./notification.service";

describe("tiersDueForDays", () => {
  it("returns every tier whose threshold has been reached", () => {
    expect(tiersDueForDays(31)).toEqual([]);
    expect(tiersDueForDays(30)).toEqual(["30_day"]);
    expect(tiersDueForDays(10)).toEqual(["30_day", "14_day"]);
    expect(tiersDueForDays(7)).toEqual(["30_day", "14_day", "7_day"]);
    expect(tiersDueForDays(-5)).toEqual(["30_day", "14_day", "7_day", "expired"]);
  });
});
