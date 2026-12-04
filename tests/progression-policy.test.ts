import { describe, expect, it } from "vitest";
import { calculateStreaks, DEFAULT_REWARDS, getDailyPerformance, getLevelInfo, rewardConfigurationSchema } from "@/features/progression/xp-policy";

describe("XP policy", () => {
  it.each([[0, 1, 0], [499, 1, 499], [500, 2, 0], [999, 2, 499], [1000, 3, 0], [2000, 5, 0], [4500, 10, 0]])("levels %i XP deterministically", (xp, level, progressXP) => {
    expect(getLevelInfo(xp)).toMatchObject({ level, progressXP, remainingXP: 500 - progressXP });
  });
  it("rejects negative and fractional totals", () => {
    expect(() => getLevelInfo(-1)).toThrow();
    expect(() => getLevelInfo(1.5)).toThrow();
  });
  it.each([[0, "LOST DAY"], [99, "LOST DAY"], [100, "SAVED DAY"], [199, "SAVED DAY"], [200, "PRODUCTIVE DAY"], [299, "PRODUCTIVE DAY"], [300, "STRONG DAY"]])("classifies historic %i XP", (xp, tier) => {
    expect(getDailyPerformance(xp).tier).toBe(tier);
  });
  it("does not finalize today's unfinished day as Lost", () => {
    expect(getDailyPerformance(0, true)).toMatchObject({ label: "In progress", remainingXP: 100, nextTier: "Saved Day" });
    expect(getDailyPerformance(100, true)).toMatchObject({ label: "SAVED DAY", remainingXP: 100, nextTier: "Productive Day" });
  });
  it("validates every category's reward, rejects unknown keys, negatives and fractions", () => {
    expect(rewardConfigurationSchema.parse(DEFAULT_REWARDS).DSA).toBe(100);
    for (const input of [{ DSA: 100 }, { ...DEFAULT_REWARDS, DSA: -1 }, { ...DEFAULT_REWARDS, DSA: 1.5 }, { ...DEFAULT_REWARDS, DSA: 10001 }, { ...DEFAULT_REWARDS, UNKNOWN: 100 }]) expect(rewardConfigurationSchema.safeParse(input).success).toBe(false);
    expect(rewardConfigurationSchema.parse({ ...DEFAULT_REWARDS, DSA: 0 }).DSA).toBe(0);
  });
});

describe("derived consistency streaks", () => {
  const today = "2026-10-26";
  it("handles empty history", () => expect(calculateStreaks([], today)).toEqual({ current: 0, longest: 0 }));
  it("keeps yesterday's streak during the unfinished current day", () => {
    expect(calculateStreaks([{ dateKey: "2026-10-24", xp: 100 }, { dateKey: "2026-10-25", xp: 150 }, { dateKey: today, xp: 50 }], today)).toEqual({ current: 2, longest: 2 });
  });
  it("extends as soon as today qualifies", () => {
    expect(calculateStreaks([{ dateKey: "2026-10-25", xp: 100 }, { dateKey: today, xp: 100 }], today)).toEqual({ current: 2, longest: 2 });
  });
  it("resets after a fully missed day while retaining the historical longest", () => {
    expect(calculateStreaks([{ dateKey: "2026-10-23", xp: 100 }, { dateKey: "2026-10-24", xp: 100 }], today)).toEqual({ current: 0, longest: 2 });
  });
  it("ignores future completions for both current and historical streaks", () => {
    expect(calculateStreaks([{ dateKey: today, xp: 100 }, { dateKey: "2026-10-27", xp: 100 }, { dateKey: "2026-10-28", xp: 100 }], today)).toEqual({ current: 1, longest: 1 });
  });
  it("recomputes when a reversal invalidates yesterday", () => {
    expect(calculateStreaks([{ dateKey: "2026-10-24", xp: 100 }, { dateKey: "2026-10-25", xp: 100 }, { dateKey: "2026-10-25", xp: -100 }], today)).toEqual({ current: 0, longest: 1 });
  });
  it("handles grace at month/year boundaries and combines one day's activity", () => {
    expect(calculateStreaks([{ dateKey: "2026-12-31", xp: 100 }, { dateKey: "2027-01-01", xp: 50 }, { dateKey: "2027-01-01", xp: 50 }], "2027-01-01")).toEqual({ current: 2, longest: 2 });
  });
});
