import { Crosshair } from "lucide-react";
import { Card } from "@/components/ui/card";
import { MissionCard } from "./mission-card";
import { MissionForm } from "./mission-form";
import { MissionProgress } from "./mission-progress";
import { DAILY_LIMITS, getMissionProgress, PRIORITY_LABELS, type MissionItem, type MissionPriority } from "@/features/missions/mission-schemas";

export function MissionSection({ missions, priority }: { missions: MissionItem[]; priority: MissionPriority }) {
  const completed = missions.filter(mission => mission.status === "COMPLETED").length;
  return (
    <section aria-label={`${PRIORITY_LABELS[priority]} missions`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className={`text-sm font-medium ${priority === "MUST_DO" ? "text-primary" : "text-foreground"}`}>{PRIORITY_LABELS[priority]} <span className="ml-1 font-mono text-[11px] font-normal text-muted">{completed}/{missions.length} completed</span></h3>
        <span className="font-mono text-[10px] text-muted">{missions.length} of {DAILY_LIMITS[priority]} slots used</span>
      </div>
      <div className="space-y-3">
        {[...missions].sort((left, right) => Number(left.status === "COMPLETED") - Number(right.status === "COMPLETED")).map(mission => <MissionCard key={mission.id} mission={mission} />)}
        {!missions.length && <div className="rounded-xl border border-dashed border-border px-5 py-6 text-xs leading-6 text-muted">{priority === "MUST_DO" ? "No Must-Do missions scheduled. Choose a small, meaningful priority." : "No Optional missions. Keep extra work optional."}</div>}
      </div>
    </section>
  );
}

export function MissionBoard({ missions, dateKey, heading, sidebar }: { missions: MissionItem[]; dateKey: string; heading: string; sidebar?: React.ReactNode }) {
  const progress = getMissionProgress(missions);
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-base font-medium"><Crosshair size={18} strokeWidth={1.5} className="text-primary" aria-hidden="true" /> {heading}</h2>
        {!!missions.length && <MissionForm dateKey={dateKey} slots={progress} />}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_250px]">
        <div className="min-w-0 space-y-7">
          {missions.length ? <>
            <MissionSection missions={missions.filter(mission => mission.priority === "MUST_DO")} priority="MUST_DO" />
            <MissionSection missions={missions.filter(mission => mission.priority === "OPTIONAL")} priority="OPTIONAL" />
          </> : <Card className="empty-state flex min-h-80 flex-col items-center justify-center px-5 py-12 text-center sm:px-10">
            <div className="mb-6 flex size-16 items-center justify-center rounded-full border border-primary/20 bg-primary/5 text-primary"><Crosshair size={28} strokeWidth={1.2} aria-hidden="true" /></div>
            <h3 className="text-xl font-medium tracking-tight">Your mission board is clear.</h3>
            <p className="mt-3 mb-6 max-w-sm text-sm leading-6 text-muted">Create your first mission to begin building momentum. Start with one clear next step.</p>
            <MissionForm dateKey={dateKey} slots={progress} />
            <p className="mt-5 text-[11px] leading-5 text-muted">Up to 3 Must-Do missions and 2 Optional missions per day.</p>
          </Card>}
        </div>
        <aside aria-label="Mission progress"><MissionProgress missions={missions} />{sidebar}</aside>
      </div>
    </>
  );
}
