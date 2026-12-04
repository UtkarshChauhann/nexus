import { describe, expect, it } from "vitest";
import { acknowledgeDuration, focusDisplayAge, focusTemplateSchema, formatFocusTime, makeFocusPlan, MAX_CHECKPOINT_GAP_MS, splitAcknowledgedTime } from "@/features/focus/focus-policy";

describe("bounded focus timer policy", () => {
  it("snapshots exactly Work / Break / Work in seconds", () => {
    expect(makeFocusPlan({ workMinutes: 20, breakMinutes: 5 })).toEqual([{ kind: "WORK", seconds: 1200 }, { kind: "BREAK", seconds: 300 }, { kind: "WORK", seconds: 1200 }]);
  });
  it.each([{ workMinutes: 0, breakMinutes: 5 }, { workMinutes: 91, breakMinutes: 5 }, { workMinutes: 20, breakMinutes: 31 }, { workMinutes: 1.5, breakMinutes: 2 }, { workMinutes: 20, breakMinutes: 5, focusedSeconds: 9999 }])("rejects unreasonable or fabricated configuration %#", input => {
    expect(focusTemplateSchema.safeParse(input).success).toBe(false);
  });
  it("caps at the remaining interval and never credits backwards/stale clocks", () => {
    const start = new Date("2026-10-28T10:00:00Z");
    expect(acknowledgeDuration(start, new Date(start.getTime() + 5000), 1000)).toEqual({ interrupted: false, milliseconds: 1000 });
    expect(acknowledgeDuration(start, new Date(start.getTime() + MAX_CHECKPOINT_GAP_MS + 1), 60000)).toEqual({ interrupted: true, milliseconds: 0 });
    expect(acknowledgeDuration(start, new Date(start.getTime() - 1), 60000)).toEqual({ interrupted: true, milliseconds: 0 });
  });
  it("splits fractional seconds across Kolkata midnight and year rollover", () => {
    expect(splitAcknowledgedTime(new Date("2026-12-31T18:29:59.750Z"), 1000).map(slice => [slice.dateKey, slice.activeMilliseconds])).toEqual([["2026-12-31", 250], ["2027-01-01", 750]]);
    expect(splitAcknowledgedTime(new Date(), 0)).toEqual([]);
  });
  it("formats a bounded countdown without negative values", () => {
    expect(formatFocusTime(-1)).toBe("00:00"); expect(formatFocusTime(1199.9)).toBe("19:59");
  });
  it("accepts a throttled background checkpoint including the two-minute boundary", () => {
    const start = new Date("2026-10-29T10:00:00Z");
    expect(acknowledgeDuration(start, new Date(start.getTime() + 60_000), 1_200_000)).toEqual({ interrupted: false, milliseconds: 60_000 });
    expect(acknowledgeDuration(start, new Date(start.getTime() + 120_000), 1_200_000)).toEqual({ interrupted: false, milliseconds: 120_000 });
    expect(MAX_CHECKPOINT_GAP_MS).toBe(120_000);
  });
  it("includes an unacknowledged server tail in display prediction after a duplicate revision response", () => {
    expect(focusDisplayAge({ checkpointAt: "2026-10-29T10:00:00Z", serverNow: "2026-10-29T10:00:10Z" }, 5000)).toBe(15_000);
    expect(focusDisplayAge({ checkpointAt: null, serverNow: "2026-10-29T10:00:10Z" }, 5000)).toBe(5000);
    expect(focusDisplayAge({ checkpointAt: "2026-10-29T10:00:10Z", serverNow: "2026-10-29T10:00:00Z" }, -5000)).toBe(0);
  });
});
