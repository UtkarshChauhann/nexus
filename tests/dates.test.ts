import { afterEach, describe, expect, it, vi } from "vitest";
import { formatStudyDate, getStudyDay, getStudyWeek, isStudyDateKey, shiftStudyDate } from "@/lib/dates";

afterEach(() => vi.unstubAllEnvs());

describe("Kolkata study calendar", () => {
  it.each(["UTC", "America/Los_Angeles", "Asia/Kolkata"])("is independent of host timezone %s", timezone => {
    vi.stubEnv("TZ", timezone);
    expect(getStudyDay(new Date("2026-10-26T18:29:59.999Z")).key).toBe("2026-10-26");
    expect(getStudyDay(new Date("2026-10-26T18:30:00.000Z")).key).toBe("2026-10-27");
    expect(getStudyDay(new Date("2026-12-31T18:30:00.000Z")).key).toBe("2027-01-01");
  });
  it("handles leap years and calendar arithmetic", () => {
    expect(isStudyDateKey("2028-02-29")).toBe(true);
    expect(isStudyDateKey("2026-02-29")).toBe(false);
    expect(isStudyDateKey("2026-02-30")).toBe(false);
    expect(isStudyDateKey("2026-13-01")).toBe(false);
    expect(isStudyDateKey("2026-1-01")).toBe(false);
    expect(shiftStudyDate("2028-02-28", 1)).toBe("2028-02-29");
    expect(shiftStudyDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(() => shiftStudyDate("2026-02-30", 1)).toThrow(RangeError);
  });
  it("returns Monday–Sunday across year boundaries", () => {
    const days = getStudyWeek("2027-01-03");
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-12-28");
    expect(days[6]).toBe("2027-01-03");
    expect(getStudyWeek("2026-10-26")[0]).toBe("2026-10-26");
    expect(formatStudyDate("2026-10-26")).toContain("Monday");
  });
});
