import Link from "next/link";
import { ArrowUpRight, Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { getStageProgress, type TargetItem } from "@/features/targets/target-schemas";

export function ActiveTargetCard({ target }: { target: TargetItem | null }) {
  const progress = target ? getStageProgress(target.stages) : null;
  const next = target?.stages.find(stage => stage.status === "IN_PROGRESS") ?? target?.stages.find(stage => stage.status === "PENDING");
  return <Card className="mt-4 p-5">
    <h2 className="flex items-center gap-2 text-sm font-medium"><Target size={16} className="text-primary" aria-hidden="true" /> Active placement target</h2>
    {target ? <><p className="mt-4 text-base font-medium wrap-anywhere">{target.company}</p><p className="mt-1 text-xs leading-6 wrap-anywhere text-muted">{target.role}</p><p className="mt-4 font-mono text-[10px] text-primary">{next ? "NEXT ASSESSMENT" : "ASSESSMENTS"}</p><p className="mt-1 text-xs leading-6 wrap-anywhere">{next?.name ?? (target.stages.length ? "All stages resolved." : "No assessment stages yet.")}</p><p className="mt-3 text-[11px] text-muted">{progress?.completed}/{progress?.total} required stages completed{progress?.skipped ? ` · ${progress.skipped} skipped` : ""}</p></> : <p className="mt-4 text-xs leading-6 text-muted">Choose one placement target to keep your next assessment in view.</p>}
    <Link href="/targets" className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded text-xs text-primary">{target ? "Manage placement targets" : "Choose a target"}<ArrowUpRight size={13} aria-hidden="true" /></Link>
  </Card>;
}
