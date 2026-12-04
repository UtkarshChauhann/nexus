import type { Metadata } from "next";
import { connection } from "next/server";
import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { RecoveryPreview } from "@/components/recovery/recovery-preview";
import { RecoveryStatus } from "@/components/recovery/recovery-status";
import { createRecoveryService } from "@/features/recovery/recovery-service";
import { MissionBoard } from "@/components/missions/mission-section";
import { ProgressionPanel } from "@/components/progression/progression-panel";
import { ActiveTargetCard } from "@/components/targets/active-target-card";
import { TodayFocusCard } from "@/components/focus/today-focus-card";
import { createFocusService } from "@/features/focus/focus-service";
import { createProgressionService } from "@/features/progression/xp-service";
import { createTargetService, toTargetItem } from "@/features/targets/target-service";
import { createMissionService, toMissionItem } from "@/features/missions/mission-service";
import { getStudyDay, STUDY_TIMEZONE } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  await connection();
  const day = getStudyDay();
  const [missions, progression, target, focusSeconds, openFocus, recovery] = await Promise.all([
    createMissionService(prisma).listDay(day.key),
    createProgressionService(prisma).summary(day.key),
    createTargetService(prisma).active(),
    createFocusService(prisma).recordedDay(day.key),
    createFocusService(prisma).open(),
    createRecoveryService(prisma).get(day.key),
  ]);
  return (
    <>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-3 flex items-center gap-2 font-mono text-[10px] tracking-[0.17em] text-primary"><span className="h-px w-5 bg-primary/60" aria-hidden="true" /> YOUR DAILY COMMAND CENTER</p>
          <h1 className="text-4xl font-semibold tracking-[-0.045em] sm:text-[42px]">Today<span className="text-primary">.</span></h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-muted">Clear the noise. Find your focus. Move one step forward.</p>
        </div>
        <div className="pb-1 text-sm sm:text-right">
          <div className="flex items-center gap-2 sm:justify-end"><CalendarDays size={14} className="text-muted" aria-hidden="true" /><time dateTime={day.key}>{day.label}</time></div>
          <p className="mt-2 font-mono text-[10px] tracking-wide text-muted">{STUDY_TIMEZONE} <span className="px-1 text-border">/</span> IST · UTC+05:30</p>
        </div>
      </div>
      <ProgressionPanel summary={progression} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><p className="text-xs leading-6 text-muted">{recovery ? "Keep the next step small and clear." : "Need a smaller starting point? The day isn’t over."}</p><div className="flex flex-wrap items-center gap-2">{!recovery && <RecoveryPreview />}<Link href="/reviews" className="mission-action">Daily Review</Link></div></div>
      {recovery && <RecoveryStatus plan={recovery} />}
      <MissionBoard missions={missions.map(toMissionItem)} dateKey={day.key} heading="Today’s Missions" sidebar={<><ActiveTargetCard target={target ? toTargetItem(target) : null} /><TodayFocusCard seconds={focusSeconds} open={openFocus} /></>} />
      <footer className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 font-mono text-[9px] tracking-wide text-muted"><span>NEXUS <span className="px-2 text-border">/</span> PERSONAL MISSION CONTROL</span><span>ONE CLEAR DAY AT A TIME.</span></footer>
    </>
  );
}
