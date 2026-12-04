import type { Mission, RecoveryPlan } from "@/generated/prisma/client";

export function RecoveryStatus({ plan }: { plan: RecoveryPlan & { replacedMissions: Mission[] } }) {
  return <section aria-label="Recovery plan history" className="mb-6 rounded-lg border border-success/20 bg-success/5 px-4 py-3">
    <p className="text-xs font-medium text-success">Recovery Mode · Start with one small win.</p>
    <p className="mt-2 text-xs leading-6 text-muted">One recovery plan activated for {plan.dateKey}. Study and complete these missions normally; XP follows your usual rewards.</p>
    {!!plan.replacedMissions.length && <details className="mt-2 text-xs text-muted"><summary className="min-h-11 cursor-pointer py-3">{plan.replacedMissions.length} replaced missions retained in history</summary><ul className="list-inside list-disc space-y-2">{plan.replacedMissions.map(mission => <li key={mission.id} className="wrap-anywhere">{mission.title} · {mission.dateKey} · Replaced for this recovery plan</li>)}</ul><p className="mt-2 leading-6">These missions do not use daily capacity. Restoration is not available yet.</p></details>}
  </section>;
}
