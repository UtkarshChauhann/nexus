import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { FocusLauncher } from "@/components/focus/focus-launcher";
import { FocusTimer } from "@/components/focus/focus-timer";
import { FocusSummary } from "@/components/focus/focus-summary";
import { createFocusService } from "@/features/focus/focus-service";
import { focusIdSchema, isFocusOpen } from "@/features/focus/focus-schemas";
import { createMissionService, toMissionItem } from "@/features/missions/mission-service";
import { getStudyDay } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { createShieldService } from "@/features/shield/shield-service";

export const metadata: Metadata = { title: "Focus" };

export default async function FocusPage({ searchParams }: { searchParams: Promise<{ session?: string | string[] }> }) {
  await connection();
  const service = createFocusService(prisma);
  const query = await searchParams;
  let error = "";
  if (query.session !== undefined) {
    const parsed = focusIdSchema.safeParse({ id: query.session });
    if (parsed.success) {
      const exists = await prisma.focusSession.findUnique({ where: { id: parsed.data.id }, select: { id: true } });
      if (exists) {
        const session = await service.get(parsed.data);
        return isFocusOpen(session.status) ? <FocusTimer key={session.id} initial={session} /> : <FocusSummary session={session} />;
      }
    }
    error = "That focus session is unavailable. Your current session, if any, can be opened from Focus.";
  }
  const open = await service.open();
  if (open) redirect(`/focus?session=${open.id}`);
  const [missions, template, shield] = await Promise.all([createMissionService(prisma).listDay(getStudyDay().key), service.template(), createShieldService(prisma).status()]);
  const pending = missions.filter(mission => mission.status === "PENDING").sort((left, right) => Number(left.priority === "OPTIONAL") - Number(right.priority === "OPTIONAL"));
  return <FocusLauncher missions={pending.map(toMissionItem)} template={template} shield={shield} initialError={error} />;
}
