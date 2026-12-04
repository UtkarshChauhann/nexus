import Link from "next/link";
import { Card } from "@/components/ui/card";
import { MissionForm } from "./mission-form";
import { PendingMissionActions } from "./pending-mission-actions";
import { CATEGORY_LABELS, DAILY_LIMITS, getMissionProgress, type MissionItem } from "@/features/missions/mission-schemas";
import { formatStudyDate } from "@/lib/dates";

export function WeekPlanner({ dates, missions, today }: { dates: string[]; missions: MissionItem[]; today: string }) {
  return <section aria-labelledby="week-planner-title"><h2 id="week-planner-title" className="text-xl font-medium">Plan Week</h2><p className="mt-2 mb-6 text-xs leading-6 text-muted">Five to ten minutes. Choose only the days you need. Estimates describe your plan; they aren’t recorded focus time.</p>
    <div className="grid items-start gap-5 md:grid-cols-2">{dates.map(date => {
      const day = missions.filter(mission => mission.dateKey === date), progress = getMissionProgress(day);
      return <Card key={date} className="min-w-0 p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-medium"><Link className="rounded hover:text-primary" href={`/week?date=${date}`}>{formatStudyDate(date, { weekday: "long", day: "numeric", month: "short" })}</Link></h3><p className="mt-2 font-mono text-xs text-muted">{day.reduce((sum, mission) => sum + mission.estimatedMinutes, 0)} MIN PLANNED ESTIMATE</p></div><MissionForm dateKey={date} slots={progress} planning /></div>
        {(["MUST_DO", "OPTIONAL"] as const).map(priority => <section key={priority} className="mt-5 border-t border-border pt-4" aria-label={`${date} ${priority === "MUST_DO" ? "Must-Do" : "Optional"} plans`}><h4 className={`text-sm font-medium ${priority === "MUST_DO" ? "text-primary" : "text-muted"}`}>{priority === "MUST_DO" ? "Must-Do" : "Optional"}<span className="ml-2 font-mono text-xs text-muted">{DAILY_LIMITS[priority] - day.filter(mission => mission.priority === priority).length} slots remaining</span></h4><ul className="mt-3 space-y-4">{day.filter(mission => mission.priority === priority).map(mission => <li key={mission.id} className="min-w-0"><p className={`text-sm leading-6 wrap-anywhere ${mission.status === "COMPLETED" ? "text-success" : ""}`}>{mission.title}</p><p className="mt-1 text-xs leading-5 text-muted">{CATEGORY_LABELS[mission.category]} · {mission.estimatedMinutes}m estimate · {mission.status === "COMPLETED" ? "Completed" : "Pending"}{mission.recovery ? " · Recovery" : ""}</p>{mission.status === "PENDING" && <div className="mt-2"><MissionForm dateKey={date} mission={mission} planning /><PendingMissionActions mission={mission} today={today} /></div>}</li>)}</ul>{!day.some(mission => mission.priority === priority) && <p className="mt-3 text-xs text-muted">Nothing planned.</p>}</section>)}
      </Card>;
    })}</div>
  </section>;
}
