import { Card } from "@/components/ui/card";
import type { createProgressionService } from "@/features/progression/xp-service";

type Summary = Awaited<ReturnType<ReturnType<typeof createProgressionService>["summary"]>>;

export function ProgressionPanel({ summary }: { summary: Summary }) {
  return <Card className="mb-8 grid grid-cols-2 gap-x-5 gap-y-6 p-5 lg:grid-cols-4" aria-label="Study progression">
    <div className="min-w-0"><p className="font-mono text-[10px] tracking-wide text-muted">CURRENT LEVEL</p><p className="mt-2 text-lg font-medium">Level {summary.level}</p><p className="mt-1 text-[11px] text-muted">{summary.name}</p><progress className="mission-progress mt-3 h-1 w-full" max={summary.nextLevelXP} value={summary.progressXP} aria-label="XP toward next level" /><p className="mt-2 font-mono text-[9px] text-muted">{summary.progressXP}/{summary.nextLevelXP} XP to Level {summary.level + 1}</p></div>
    <div className="min-w-0"><p className="font-mono text-[10px] tracking-wide text-muted">TOTAL XP</p><p className="mt-2 font-mono text-2xl text-primary">{summary.totalXP}</p><p className="mt-2 text-[11px] leading-5 text-muted">{summary.remainingXP} XP to the next level.</p></div>
    <div className="min-w-0"><p className="font-mono text-[10px] tracking-wide text-muted">TODAY’S XP</p><p className="mt-2 font-mono text-2xl text-primary">{summary.todayXP}</p><p className="mt-2 text-[10px] font-medium text-foreground">{summary.performance.label}</p><p className="mt-1 text-[11px] leading-5 text-muted">{summary.performance.nextTier ? `${summary.performance.remainingXP} XP to ${summary.performance.nextTier}.` : "Strong Day reached. Today is still in progress."}</p></div>
    <div className="min-w-0"><p className="font-mono text-[10px] tracking-wide text-muted">CURRENT STREAK</p><p className="mt-2 font-mono text-2xl text-success">{summary.streak.current}<span className="ml-1.5 text-xs text-muted">{summary.streak.current === 1 ? "day" : "days"}</span></p><p className="mt-2 text-[11px] leading-5 text-muted">Longest: {summary.streak.longest} {summary.streak.longest === 1 ? "day" : "days"}. A day qualifies at 100 XP.</p></div>
  </Card>;
}
