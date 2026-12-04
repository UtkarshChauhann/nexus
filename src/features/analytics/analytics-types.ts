import type { DistractionType, MissionCategory, MissionPriority } from "@/generated/prisma/client";
import type { getMissionProgress } from "@/features/missions/mission-schemas";

export type CategoryKey = MissionCategory | "UNASSIGNED";
export type AnalyticsMission = {
  id: string; title: string; dateKey: string; category: MissionCategory;
  priority: MissionPriority; status: "PENDING" | "COMPLETED";
  deletedAt?: Date | null; droppedAt?: Date | null;
};
export type WorkContribution = { dateKey: string; sessionId: string; milliseconds: number; category: CategoryKey };
export type ActivityRecords = {
  missions: AnalyticsMission[];
  xp: { dateKey: string; xp: number; entries: number }[];
  work: WorkContribution[];
  distractions: { dateKey: string; type: DistractionType; count: number }[];
  completedSessionDates: string[];
};
export type AnalyticsDay = {
  dateKey: string; temporal: "PAST" | "TODAY" | "FUTURE";
  classification: string; finalTier: string | null; intensity: number;
  xp: number; xpEntries: number; focusMilliseconds: number; distractions: number;
  progress: ReturnType<typeof getMissionProgress>;
  completedMissions: Pick<AnalyticsMission, "id" | "title" | "category">[];
};
export type WeekSummary = {
  focusMilliseconds: number; plannedMissions: number; completedMissions: number;
  mustDoCompleted: number; mustDoTotal: number; mustDoPercentage: number;
  optionalCompleted: number; optionalTotal: number; optionalPercentage: number;
  xp: number; distractions: number; workSessionCount: number;
  averageSessionMilliseconds: number | null; completedSessions: number;
  dsaMissionsCompleted: number; hasActivity: boolean;
  consistency: { strong: number; productive: number; saved: number; lost: number; finalized: number };
  categories: { category: CategoryKey; milliseconds: number }[];
  distractionTypes: { type: DistractionType; count: number }[];
};
