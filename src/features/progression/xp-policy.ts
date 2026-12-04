import { z } from "zod";
import { missionCategorySchema } from "@/features/missions/mission-schemas";
import { shiftStudyDate } from "@/lib/dates";

export const rewardConfigurationSchema = z.record(missionCategorySchema, z.number().int().min(0).max(10_000));
export const DEFAULT_REWARDS = rewardConfigurationSchema.parse({
  DSA: 100, CORE_CS: 50, DEVELOPMENT: 50, PROJECTS: 50, INTERVIEW: 50,
  SPOKEN_ENGLISH: 50, BEHAVIORAL_HR: 50, JOB_APPLICATIONS: 25, COLLEGE: 25, OTHER: 25,
});

export const DAILY_POLICY = z.strictObject({ saved: z.number().int().positive(), productive: z.number().int(), strong: z.number().int() })
  .refine(policy => policy.saved < policy.productive && policy.productive < policy.strong)
  .parse({ saved: 100, productive: 200, strong: 300 });
export const LEVEL_XP = 500;

export function getLevelInfo(totalXP: number) {
  if (!Number.isSafeInteger(totalXP) || totalXP < 0) throw new RangeError("XP must be a nonnegative integer.");
  const level = Math.floor(totalXP / LEVEL_XP) + 1;
  const progressXP = totalXP % LEVEL_XP;
  const name = level >= 10 ? "Interview Practitioner" : level >= 5 ? "Consistent Learner" : "Beginner";
  return { level, name, totalXP, progressXP, nextLevelXP: LEVEL_XP, remainingXP: LEVEL_XP - progressXP, percentage: progressXP / LEVEL_XP * 100 };
}

export function getDailyPerformance(xp: number, isToday = false) {
  const tier = xp >= DAILY_POLICY.strong ? "STRONG DAY" : xp >= DAILY_POLICY.productive ? "PRODUCTIVE DAY" : xp >= DAILY_POLICY.saved ? "SAVED DAY" : "LOST DAY";
  const next = xp < DAILY_POLICY.saved ? DAILY_POLICY.saved : xp < DAILY_POLICY.productive ? DAILY_POLICY.productive : xp < DAILY_POLICY.strong ? DAILY_POLICY.strong : null;
  return {
    tier,
    label: isToday && tier === "LOST DAY" ? "In progress" : tier,
    remainingXP: next === null ? 0 : next - xp,
    nextTier: next === DAILY_POLICY.saved ? "Saved Day" : next === DAILY_POLICY.productive ? "Productive Day" : next === DAILY_POLICY.strong ? "Strong Day" : null,
  };
}

export function calculateStreaks(days: ReadonlyArray<{ dateKey: string; xp: number }>, today: string) {
  const totals = new Map<string, number>();
  for (const day of days) if (day.dateKey <= today) totals.set(day.dateKey, (totals.get(day.dateKey) ?? 0) + day.xp);
  const qualified = new Set([...totals].filter(([, xp]) => xp >= DAILY_POLICY.saved).map(([date]) => date));
  let yesterday: string | null = null;
  try { yesterday = shiftStudyDate(today, -1); } catch { /* Calendar boundary. */ }
  let cursor = qualified.has(today) ? today : yesterday;
  let current = 0;
  while (cursor && qualified.has(cursor)) {
    current++;
    try { cursor = shiftStudyDate(cursor, -1); } catch { break; }
  }
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const date of [...qualified].sort()) {
    run = previous && shiftStudyDate(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return { current, longest };
}
