import { Check, Crosshair } from "lucide-react";
import { Card } from "@/components/ui/card";
import { getMissionProgress, type MissionItem } from "@/features/missions/mission-schemas";

export function MissionProgress({ missions }: { missions: MissionItem[] }) {
  const progress = getMissionProgress(missions);
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 text-sm font-medium"><Crosshair size={16} className="text-primary" aria-hidden="true" /> Daily progress</h2>
      <p className="mt-6 font-mono text-3xl tracking-tight text-primary">{progress.mustDoPercentage}<span className="ml-1 text-lg text-muted">%</span></p>
      <p className="mt-2 text-xs text-muted">Must-Do completion</p>
      <progress className="mission-progress mt-4 h-1.5 w-full" max={100} value={progress.mustDoPercentage} aria-label="Must-Do completion" />
      <p className="mt-3 text-[11px] leading-5 text-muted">{progress.mustDoTotal === 0 ? "No Must-Do missions yet. Add one clear priority to get started." : "Your essentials set the pace. Optional missions are extra progress."}</p>
      <dl className="mt-5 space-y-3 border-t border-border pt-4 text-xs">
        <div className="flex justify-between gap-3"><dt className="text-muted">Must-Do</dt><dd className="font-mono">{progress.mustDoCompleted}/{progress.mustDoTotal}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">Optional</dt><dd className="font-mono">{progress.optionalCompleted}/{progress.optionalTotal}</dd></div>
        <div className="flex justify-between gap-3 border-t border-border pt-3"><dt className="flex items-center gap-1.5 text-muted"><Check size={12} aria-hidden="true" /> All completed</dt><dd className="font-mono text-success">{progress.overallCompleted}/{progress.overallTotal}</dd></div>
      </dl>
    </Card>
  );
}
