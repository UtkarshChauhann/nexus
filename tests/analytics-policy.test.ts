import { describe, expect, it } from "vitest";
import { buildAnalyticsDays, compareMetric, dailyClassification, formatDuration, heatmapIntensity, heatmapPeriod, summarizeWeek, weeklyPeriod } from "@/features/analytics/analytics-policy";
import type { ActivityRecords } from "@/features/analytics/analytics-types";
import { getStudyDay, getStudyWeek } from "@/lib/dates";

const today = "2026-10-30";
const empty = (): ActivityRecords => ({ missions: [], xp: [], work: [], distractions: [], completedSessionDates: [] });
describe("analytics calendar and intensity policy", () => {
  it.each([[-20, 0], [0, 0], [99, 0], [100, 1], [149, 1], [150, 2], [199, 2], [200, 3], [299, 3], [300, 4], [900, 4]])("maps %i net XP to intensity %i", (xp, expected) => expect(heatmapIntensity(xp)).toBe(expected));
  it("builds exactly thirteen complete Monday–Sunday weeks, including this week", () => {
    const period = heatmapPeriod(today, today);
    expect(period).toMatchObject({ start: "2026-08-03", end: "2026-11-01", previous: "2026-08-02", next: null });
    expect(period.dates).toHaveLength(91);
    expect(new Set(period.dates).size).toBe(91);
    for (let week = 0; week < 13; week++) expect(getStudyWeek(period.dates[week * 7])).toEqual(period.dates.slice(week * 7, week * 7 + 7));
  });
  it("navigates nonoverlapping historical periods and returns to the current period", () => {
    const current = heatmapPeriod(today, today);
    const past = heatmapPeriod(current.previous!, today);
    expect(past.end).toBe("2026-08-02"); expect(past.next).toBe(current.end);
    expect(past.dates.some(date => current.dates.includes(date))).toBe(false);
    expect(heatmapPeriod("2026-10-01", today).next).toBe(current.end);
    expect(() => heatmapPeriod("2026-11-09", today)).toThrow();
  });
  it("uses a Monday–Sunday week through year transitions", () => {
    expect(weeklyPeriod("2027-01-01")).toMatchObject({ start: "2026-12-28", end: "2027-01-03", previous: "2026-12-21", next: "2027-01-04" });
    expect(heatmapPeriod("2027-01-01", "2027-01-01").dates).toHaveLength(91);
  });
  it("validates dates and handles calendar boundaries without unsafe links", () => {
    for (const date of ["bad", "2026-02-30", "0000-01-01"]) expect(() => weeklyPeriod(date)).toThrow();
    expect(weeklyPeriod("0001-01-01").previous).toBeNull();
    expect(() => heatmapPeriod("0001-01-01", today)).toThrow();
    expect(() => weeklyPeriod("9999-12-31")).toThrow();
  });
  it("changes the current day at Kolkata midnight, not at the machine's midnight", () => {
    const before = getStudyDay(new Date("2026-10-30T18:29:59.999Z")).key;
    const after = getStudyDay(new Date("2026-10-30T18:30:00Z")).key;
    expect(before).toBe("2026-10-30"); expect(after).toBe("2026-10-31");
    expect(dailyClassification(before, before, 0).classification).toBe("In progress");
    expect(dailyClassification(before, after, 0).classification).toBe("LOST DAY");
  });
  it.each([[99, "LOST DAY"], [100, "SAVED DAY"], [199, "SAVED DAY"], [200, "PRODUCTIVE DAY"], [299, "PRODUCTIVE DAY"], [300, "STRONG DAY"]])("reuses existing daily classification for %i XP", (xp, expected) => {
    expect(dailyClassification("2026-10-29", today, Number(xp)).finalTier).toBe(expected);
  });
  it("keeps every current-day tier provisional and every future date scheduled", () => {
    for (const xp of [0, 100, 200, 300]) {
      const current = dailyClassification(today, today, xp);
      expect(current.classification).toMatch(/^In progress/); expect(current.finalTier).toBeNull();
    }
    expect(dailyClassification("2026-10-31", today, 900)).toEqual({ temporal: "FUTURE", classification: "Scheduled", finalTier: null });
  });
});
describe("pure analytics aggregation", () => {
  it("fills empty days without inventing successful completion", () => {
    const days = buildAnalyticsDays(getStudyWeek(today), empty(), today);
    expect(days).toHaveLength(7);
    expect(days.every(day => day.intensity === 0 && day.progress.mustDoPercentage === 0)).toBe(true);
    const week = summarizeWeek(days, empty());
    expect(week).toMatchObject({ hasActivity: false, focusMilliseconds: 0, averageSessionMilliseconds: null, plannedMissions: 0, completedMissions: 0, optionalPercentage: 0, mustDoPercentage: 0 });
    expect(week.consistency).toEqual({ strong: 0, productive: 0, saved: 0, lost: 4, finalized: 4 });
  });
  it("uses aggregate mission denominators, excludes deleted/replaced missions and handles no Must-Do missions", () => {
    const records = empty();
    records.missions = [
      { id: "a", title: "Optional", dateKey: today, category: "DSA", priority: "OPTIONAL", status: "COMPLETED" },
      { id: "b", title: "Deleted", dateKey: today, category: "DSA", priority: "MUST_DO", status: "COMPLETED", deletedAt: new Date() },
      { id: "c", title: "Replaced", dateKey: today, category: "DSA", priority: "MUST_DO", status: "PENDING", droppedAt: new Date() },
    ];
    const days = buildAnalyticsDays([today], records, today), week = summarizeWeek(days, records);
    expect(week).toMatchObject({ plannedMissions: 1, completedMissions: 1, mustDoPercentage: 0, optionalPercentage: 100, dsaMissionsCompleted: 1 });
    expect(days[0].completedMissions.map(mission => mission.title)).toEqual(["Optional"]);
  });
  it("excludes future activity and completion flags while retaining future plans", () => {
    const date = "2026-10-31", records = empty();
    records.missions = [{ id: "a", title: "Future", category: "DSA", dateKey: date, priority: "MUST_DO", status: "COMPLETED" }];
    records.xp = [{ dateKey: date, xp: 300, entries: 1 }]; records.work = [{ dateKey: date, sessionId: "a", milliseconds: 60000, category: "DSA" }];
    records.distractions = [{ dateKey: date, type: "PHONE", count: 2 }]; records.completedSessionDates = [date];
    const days = buildAnalyticsDays([date], records, today), week = summarizeWeek(days, records);
    expect(days[0]).toMatchObject({ temporal: "FUTURE", intensity: 0, xp: 0, focusMilliseconds: 0, distractions: 0, completedMissions: [] });
    expect(week).toMatchObject({ plannedMissions: 1, completedMissions: 0, workSessionCount: 0, completedSessions: 0, mustDoPercentage: 0 });
    expect(week.consistency.finalized).toBe(0);
  });
  it("sums milliseconds before formatting and averages distinct sessions over their week portions", () => {
    const records = empty();
    records.work = [{ dateKey: "2026-10-29", sessionId: "a", milliseconds: 59_500, category: "DSA" }, { dateKey: today, sessionId: "a", milliseconds: 500, category: "DSA" }, { dateKey: today, sessionId: "b", milliseconds: 120_000, category: "CORE_CS" }, { dateKey: "2026-10-25", sessionId: "a", milliseconds: 60_000, category: "DSA" }];
    const week = summarizeWeek(buildAnalyticsDays(getStudyWeek(today), records, today), records);
    expect(week).toMatchObject({ focusMilliseconds: 180_000, workSessionCount: 2, averageSessionMilliseconds: 90_000 });
    expect(week.categories.find(item => item.category === "DSA")?.milliseconds).toBe(60_000);
    expect(formatDuration(week.averageSessionMilliseconds!)).toBe("1m 30s");
  });
  it("retains explicitly unassigned work rather than discarding it", () => {
    const records = empty(); records.work = [{ dateKey: today, sessionId: "a", milliseconds: 5000, category: "UNASSIGNED" }];
    const week = summarizeWeek(buildAnalyticsDays([today], records, today), records);
    expect(week.categories.find(item => item.category === "UNASSIGNED")?.milliseconds).toBe(5000);
  });
  it("groups only explicit distraction types on their stored dates", () => {
    const records = empty(); records.distractions = [{ dateKey: today, type: "PHONE", count: 2 }, { dateKey: today, type: "YOUTUBE", count: 1 }, { dateKey: "2026-10-25", type: "PHONE", count: 9 }];
    const week = summarizeWeek(buildAnalyticsDays(getStudyWeek(today), records, today), records);
    expect(week.distractions).toBe(3);
    expect(week.distractionTypes.find(item => item.type === "PHONE")?.count).toBe(2);
    expect(week.distractionTypes.find(item => item.type === "CHATGPT_RESEARCH")?.count).toBe(0);
  });
  it("compares absolute changes without fabricating percentages from zero or missing data", () => {
    expect(compareMetric(120_000, 0, false)).toEqual({ previous: 0, difference: null });
    expect(compareMetric(2, 0, true)).toEqual({ previous: 0, difference: 2 });
    expect(compareMetric(1, 3, true).difference).toBe(-2);
    expect(compareMetric(1, null, true).difference).toBeNull();
  });
});
