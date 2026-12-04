import Link from "next/link";
import { Check, Timer } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatFocusTime } from "@/features/focus/focus-policy";
import type { FocusView } from "@/features/focus/focus-schemas";
import { FocusShell } from "./focus-shell";

export function FocusSummary({ session }: { session: FocusView }) {
  const outcome = session.status === "COMPLETED" ? "Session completed" : session.status === "INTERRUPTED" ? "Session interrupted" : "Session ended early";
  return <FocusShell back={<Link href="/today" className="mission-action">Return to Today</Link>}>
    <section className="mx-auto w-full max-w-xl text-center" aria-label="Focus session summary">
      <div className="mx-auto mb-6 flex size-12 items-center justify-center rounded-full border border-success/25 bg-success/5 text-success">{session.status === "COMPLETED" ? <Check aria-hidden="true" /> : <Timer aria-hidden="true" />}</div>
      <p className="font-mono text-[10px] tracking-widest text-success">ACKNOWLEDGED WORK SAVED</p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{outcome}.</h1>
      <p className="mt-4 text-sm leading-6 wrap-anywhere text-muted">{session.missionTitle}</p>
      <Card className="mt-8 p-6">
        <p className="text-xs text-muted">Focused time recorded</p><p className="mt-3 font-mono text-5xl text-success">{formatFocusTime(session.focusedSeconds)}</p>
        <p className="mt-4 text-xs leading-6 text-muted">{formatFocusTime(session.focusedSeconds)} recorded / {formatFocusTime(session.plannedWorkSeconds)} planned work</p>
      </Card>
      {session.distractionSummary && <p className="mt-5 text-xs leading-6 text-muted">Distractions: <span className="font-mono text-foreground">{session.distractionSummary.total}</span>{session.distractionSummary.mostCommon && <> · Most common: <span className="text-foreground">{session.distractionSummary.mostCommon}</span></>}</p>}
      <p className="mt-5 text-xs leading-6 text-muted">Breaks and pauses are excluded. Mission completion stays a separate action. Focus time earns no XP.</p>
      <Link href="/today" className="mission-action mt-7 !text-primary">Return to Today</Link>
    </section>
  </FocusShell>;
}
