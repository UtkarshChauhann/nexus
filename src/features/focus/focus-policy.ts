import { z } from "zod";
import { getStudyDay, shiftStudyDate } from "@/lib/dates";

export const CHECKPOINT_EVERY_MS = 15_000;
// Background Chromium timers can run only once per minute. Allow scheduling
// slack, while rejecting a long freeze/sleep/crash gap rather than inventing work.
export const MAX_CHECKPOINT_GAP_MS = 120_000;
export const focusTemplateSchema = z.strictObject({
  workMinutes: z.number().int().min(1).max(90),
  breakMinutes: z.number().int().min(1).max(30),
});
export const DEFAULT_FOCUS_TEMPLATE = focusTemplateSchema.parse({ workMinutes: 20, breakMinutes: 5 });
export const FOCUS_PRESETS = [[10, 3], [20, 5], [30, 5], [45, 10]] as const;
export const focusPlanSchema = z.tuple([
  z.strictObject({ kind: z.literal("WORK"), seconds: z.number().int().min(60).max(5400) }),
  z.strictObject({ kind: z.literal("BREAK"), seconds: z.number().int().min(60).max(1800) }),
  z.strictObject({ kind: z.literal("WORK"), seconds: z.number().int().min(60).max(5400) }),
]);
export type FocusPlan = z.infer<typeof focusPlanSchema>;

export function makeFocusPlan(input: unknown): FocusPlan {
  const { workMinutes, breakMinutes } = focusTemplateSchema.parse(input);
  return [{ kind: "WORK", seconds: workMinutes * 60 }, { kind: "BREAK", seconds: breakMinutes * 60 }, { kind: "WORK", seconds: workMinutes * 60 }];
}

/** Server instants only. Gaps outside the bounded lease earn nothing. */
export function acknowledgeDuration(checkpointAt: Date, now: Date, remainingMs: number) {
  const gap = now.getTime() - checkpointAt.getTime();
  const interrupted = gap < 0 || gap > MAX_CHECKPOINT_GAP_MS;
  return { interrupted, milliseconds: interrupted ? 0 : Math.max(0, Math.min(gap, remainingMs)) };
}

export function splitAcknowledgedTime(start: Date, milliseconds: number) {
  const slices: { dateKey: string; startedAt: Date; endedAt: Date; activeMilliseconds: number }[] = [];
  let cursor = start.getTime();
  const end = cursor + milliseconds;
  while (cursor < end) {
    const dateKey = getStudyDay(new Date(cursor)).key;
    // Asia/Kolkata's modern study-day boundary is explicitly UTC+05:30, never host local time.
    const midnight = new Date(`${shiftStudyDate(dateKey, 1)}T00:00:00+05:30`).getTime();
    const until = Math.min(end, midnight);
    slices.push({ dateKey, startedAt: new Date(cursor), endedAt: new Date(until), activeMilliseconds: until - cursor });
    cursor = until;
  }
  return slices;
}

export function formatFocusTime(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60).toString().padStart(2, "0")}:${(safe % 60).toString().padStart(2, "0")}`;
}

/** Display prediction only: ledger credit always comes from server transitions. */
export function focusDisplayAge(snapshot: { serverNow: string; checkpointAt: string | null }, sinceResponseMs: number) {
  const unacknowledged = snapshot.checkpointAt ? Date.parse(snapshot.serverNow) - Date.parse(snapshot.checkpointAt) : 0;
  return Math.max(0, unacknowledged) + Math.max(0, sinceResponseMs);
}
