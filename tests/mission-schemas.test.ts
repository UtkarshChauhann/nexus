import { describe, expect, it } from "vitest";
import { completeMissionSchema, createMissionSchema, deleteMissionSchema, getMissionProgress, reopenMissionSchema, rescheduleMissionSchema, updateMissionSchema } from "@/features/missions/mission-schemas";

const valid = { title: "  Revise arrays  ", category: "DSA", priority: "MUST_DO", dateKey: "2026-10-26", estimatedMinutes: 20 };

describe("strict mission validation", () => {
  it("trims text and converts empty optional text to null", () => {
    expect(createMissionSchema.parse({ ...valid, description: "  ", notes: "  Remember edge cases  " })).toMatchObject({ title: "Revise arrays", description: null, notes: "Remember edge cases" });
  });
  it.each([
    { title: " " }, { title: "x".repeat(121) }, { description: "x".repeat(2001) },
    { notes: "x".repeat(4001) }, { category: "UNKNOWN" }, { priority: "URGENT" },
    { dateKey: "2026-02-30" }, { dateKey: "2026-02-29" }, { dateKey: "2026-2-01" },
    { dateKey: "not-a-date" }, { estimatedMinutes: 0 }, { estimatedMinutes: -1 },
    { estimatedMinutes: 1.5 }, { estimatedMinutes: 481 }, { estimatedMinutes: Number.NaN },
    { status: "COMPLETED" }, { actualMinutes: 20 }, { deletedAt: new Date() },
  ])("rejects invalid or arbitrary create fields: %j", change => {
    expect(createMissionSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
  it("rejects arbitrary update fields and unsupported status transitions", () => {
    const id = "cm123456789012345678901234";
    expect(updateMissionSchema.safeParse({ ...valid, id, status: "COMPLETED" }).success).toBe(false);
    expect(completeMissionSchema.safeParse({ id, status: "PENDING" }).success).toBe(false);
    for (const schema of [completeMissionSchema, reopenMissionSchema, deleteMissionSchema]) {
      expect(schema.safeParse({ id: "invalid" }).success).toBe(false);
      expect(schema.safeParse({ id }).success).toBe(true);
    }
    expect(rescheduleMissionSchema.safeParse({ id, dateKey: "2026-02-30" }).success).toBe(false);
  });
});

describe("computed mission progress", () => {
  it("uses only Must-Do missions for the main percentage", () => {
    const result = getMissionProgress([
      { priority: "MUST_DO", status: "COMPLETED" }, { priority: "MUST_DO", status: "PENDING" },
      { priority: "OPTIONAL", status: "PENDING" }, { priority: "OPTIONAL", status: "COMPLETED" },
      { priority: "MUST_DO", status: "COMPLETED", deletedAt: new Date() },
    ]);
    expect(result).toEqual({ mustDoCompleted: 1, mustDoTotal: 2, optionalCompleted: 1, optionalTotal: 2, overallCompleted: 2, overallTotal: 4, mustDoPercentage: 50 });
  });
  it("never treats an empty or optional-only day as complete", () => {
    expect(getMissionProgress([]).mustDoPercentage).toBe(0);
    expect(getMissionProgress([{ priority: "OPTIONAL", status: "COMPLETED" }]).mustDoPercentage).toBe(0);
  });
});
