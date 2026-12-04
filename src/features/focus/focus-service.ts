import "server-only";
import type { FocusSession, Prisma, PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { studyDateSchema } from "@/features/missions/mission-schemas";
import { acknowledgeDuration, DEFAULT_FOCUS_TEMPLATE, focusPlanSchema, focusTemplateSchema, makeFocusPlan, splitAcknowledgedTime } from "./focus-policy";
import { focusIdSchema, isFocusOpen, pauseFocusSchema, recoverFocusSchema, startFocusSchema, transitionFocusSchema, type FocusView } from "./focus-schemas";
import { sessionDistractionSummary } from "@/features/distractions/distraction-service";

export class FocusError extends Error {}

/** The injected server clock makes every accounting transition deterministic in tests. */
export function createFocusService(db: PrismaClient, clock: () => Date = () => new Date()) {
  async function find(tx: Prisma.TransactionClient, id: string) {
    const session = await tx.focusSession.findUnique({ where: { id } });
    if (!session) throw new FocusError("This focus session could not be found. Return to Focus to recover your current session.");
    return session;
  }

  async function view(tx: Prisma.TransactionClient, session: FocusSession, now: Date): Promise<FocusView> {
    const work = await tx.focusInterval.aggregate({ where: { sessionId: session.id, kind: "WORK" }, _sum: { activeMilliseconds: true } });
    return {
      id: session.id, missionId: session.missionId, missionTitle: session.missionTitle,
      missionDescription: session.missionDescription, status: session.status,
      ownerId: session.ownerId, revision: session.revision, currentIntervalIndex: session.currentIntervalIndex,
      intervalElapsedMilliseconds: session.intervalElapsedMilliseconds,
      plan: focusPlanSchema.parse(session.configurationSnapshot), focusedSeconds: Math.floor((work._sum.activeMilliseconds ?? 0) / 1000),
      plannedWorkSeconds: session.plannedWorkSeconds, plannedBreakSeconds: session.plannedBreakSeconds,
      pauseReason: session.pauseReason, startedAt: session.startedAt.toISOString(), endedAt: session.endedAt?.toISOString() ?? null,
      serverNow: now.toISOString(), checkpointAt: session.checkpointAt?.toISOString() ?? null,
      ...(!isFocusOpen(session.status) ? { distractionSummary: await sessionDistractionSummary(tx, session.id) } : {}),
    };
  }

  function checkOwner(session: FocusSession, ownerId: string) {
    if (session.ownerId !== ownerId) throw new FocusError("This session was opened in another tab. Reload Focus to take over safely; acknowledged time is preserved.");
  }

  async function acknowledge(tx: Prisma.TransactionClient, session: FocusSession, now: Date) {
    if (session.status !== "RUNNING" || !session.checkpointAt) return session;
    const plan = focusPlanSchema.parse(session.configurationSnapshot);
    const interval = plan[session.currentIntervalIndex];
    const remainingMs = interval.seconds * 1000 - session.intervalElapsedMilliseconds;
    const credit = acknowledgeDuration(session.checkpointAt, now, remainingMs);
    if (credit.interrupted) {
      return tx.focusSession.update({ where: { id: session.id }, data: {
        status: "PAUSED", pauseReason: "STALE", checkpointAt: null, revision: { increment: 1 },
      } });
    }
    for (const slice of splitAcknowledgedTime(session.checkpointAt, credit.milliseconds)) {
      await tx.focusInterval.create({ data: {
        ...slice, sessionId: session.id, intervalIndex: session.currentIntervalIndex,
        revision: session.revision, kind: interval.kind,
      } });
    }
    const elapsed = session.intervalElapsedMilliseconds + credit.milliseconds;
    const finished = elapsed >= interval.seconds * 1000;
    const completed = finished && session.currentIntervalIndex === plan.length - 1;
    return tx.focusSession.update({ where: { id: session.id }, data: {
      intervalElapsedMilliseconds: elapsed, revision: { increment: 1 },
      status: completed ? "COMPLETED" : finished ? "READY" : "RUNNING",
      checkpointAt: finished ? null : now, pauseReason: null,
      ...(completed ? { openSlot: null, endedAt: new Date(session.checkpointAt.getTime() + credit.milliseconds) } : {}),
    } });
  }

  async function transition(input: unknown, action: "checkpoint" | "pause" | "resume" | "next" | "end") {
    const pause = action === "pause" ? pauseFocusSchema.parse(input) : null;
    const data = pause ?? transitionFocusSchema.parse(input);
    return withWriteTransaction(db, async tx => {
      let session = await find(tx, data.id);
      checkOwner(session, data.ownerId);
      const now = clock();
      if (!isFocusOpen(session.status)) {
        if (action === "resume" || action === "next") throw new FocusError("This session has ended. Start a new session from a pending mission.");
        return view(tx, session, now);
      }
      // A delayed request cannot affect a newer run, pause, or interval.
      if (data.revision !== session.revision) return view(tx, session, now);
      if (action === "resume" && session.status === "PAUSED") {
        session = await tx.focusSession.update({ where: { id: session.id }, data: {
          status: "RUNNING", checkpointAt: now, pauseReason: null, revision: { increment: 1 },
        } });
      } else if (action === "next" && session.status === "READY") {
        session = await tx.focusSession.update({ where: { id: session.id }, data: {
          currentIntervalIndex: { increment: 1 }, intervalElapsedMilliseconds: 0,
          status: "RUNNING", checkpointAt: now, pauseReason: null, revision: { increment: 1 },
        } });
      } else if (action === "checkpoint" || action === "pause" || action === "end") {
        session = await acknowledge(tx, session, now);
        if (action === "pause" && session.status === "RUNNING") {
          session = await tx.focusSession.update({ where: { id: session.id }, data: {
            status: "PAUSED", checkpointAt: null, pauseReason: pause?.reason ?? "MANUAL",
          } });
        }
        if (action === "end" && isFocusOpen(session.status)) {
          const interrupted = ["STALE", "RECOVERY", "BACKGROUND", "LEFT"].includes(session.pauseReason ?? "");
          session = await tx.focusSession.update({ where: { id: session.id }, data: {
            status: interrupted ? "INTERRUPTED" : "ENDED_EARLY", endedAt: now,
            checkpointAt: null, openSlot: null, revision: { increment: 1 },
          } });
        }
      }
      return view(tx, session, now);
    });
  }

  return {
    async start(input: unknown) {
      const data = startFocusSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const now = clock();
        const mission = await tx.mission.findUnique({ where: { id: data.missionId } });
        if (!mission) throw new FocusError("This mission no longer exists. Choose a pending mission.");
        const existing = await tx.focusSession.findUnique({ where: { openSlot: 1 } });
        if (existing) return { session: await view(tx, existing, now), conflict: existing.missionId !== mission.id };
        if (mission.deletedAt || mission.droppedAt || mission.status !== "PENDING") throw new FocusError("Start Focus from a pending mission. Completed, replaced and deleted missions keep their existing focus history.");
        const settings = await tx.appSettings.findUnique({ where: { id: 1 } });
        const template = focusTemplateSchema.parse(data.template ?? settings?.focusTemplate ?? DEFAULT_FOCUS_TEMPLATE);
        const plan = makeFocusPlan(template);
        const session = await tx.focusSession.create({ data: {
          missionId: mission.id, missionTitle: mission.title, missionDescription: mission.description,
          configurationSnapshot: plan, plannedWorkSeconds: plan[0].seconds + plan[2].seconds,
          plannedBreakSeconds: plan[1].seconds, startedAt: now,
        } });
        if (data.template) await tx.appSettings.upsert({ where: { id: 1 }, create: { focusTemplate: template }, update: { focusTemplate: template } });
        return { session: await view(tx, session, now), conflict: false };
      });
    },
    async recover(input: unknown) {
      const { id, ownerId } = recoverFocusSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        let session = await find(tx, id);
        const now = clock();
        if (!isFocusOpen(session.status) || session.ownerId === ownerId) return view(tx, session, now);
        const fresh = session.pauseReason === "NEW" && session.ownerId === null;
        // Recovery never credits the unacknowledged tail from the previous document.
        session = await tx.focusSession.update({ where: { id }, data: {
          ownerId, revision: { increment: 1 }, checkpointAt: fresh ? now : null,
          status: fresh ? "RUNNING" : session.status === "READY" ? "READY" : "PAUSED",
          pauseReason: fresh || session.status === "READY" ? null : "RECOVERY",
        } });
        return view(tx, session, now);
      });
    },
    checkpoint: (input: unknown) => transition(input, "checkpoint"),
    pause: (input: unknown) => transition(input, "pause"),
    resume: (input: unknown) => transition(input, "resume"),
    next: (input: unknown) => transition(input, "next"),
    end: (input: unknown) => transition(input, "end"),
    async open() {
      const session = await db.focusSession.findUnique({ where: { openSlot: 1 } });
      return session ? view(db, session, clock()) : null;
    },
    async get(input: unknown) {
      const { id } = focusIdSchema.parse(input);
      return view(db, await find(db, id), clock());
    },
    async template() {
      const settings = await db.appSettings.findUnique({ where: { id: 1 } });
      return focusTemplateSchema.parse(settings?.focusTemplate ?? DEFAULT_FOCUS_TEMPLATE);
    },
    async recordedDay(input: unknown) {
      const dateKey = studyDateSchema.parse(input);
      const total = await db.focusInterval.aggregate({ where: { dateKey, kind: "WORK" }, _sum: { activeMilliseconds: true } });
      return Math.floor((total._sum.activeMilliseconds ?? 0) / 1000);
    },
  };
}
