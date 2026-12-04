import Link from "next/link";
import { Timer } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatFocusTime } from "@/features/focus/focus-policy";
import type { FocusView } from "@/features/focus/focus-schemas";

export function TodayFocusCard({ seconds, open }: { seconds: number; open: FocusView | null }) {
  return <Card className="mt-4 p-5">
    <h2 className="flex items-center gap-2 text-sm font-medium"><Timer size={16} className="text-primary" aria-hidden="true" />Today’s focus</h2>
    <p className="mt-4 font-mono text-2xl text-success">{formatFocusTime(seconds)}</p>
    <p className="mt-2 text-[11px] leading-5 text-muted">Recorded work · breaks and pauses excluded.</p>
    {open && <p className="mt-3 text-xs leading-6 wrap-anywhere text-muted">Open session: {open.missionTitle}</p>}
    <Link href={open ? `/focus?session=${open.id}` : "/focus"} className="mission-action mt-4 !text-primary">{open ? "Return to open session" : "Open Focus"}</Link>
  </Card>;
}
