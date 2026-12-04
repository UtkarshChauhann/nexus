"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { MissionItem } from "@/features/missions/mission-schemas";
import { FOCUS_PRESETS } from "@/features/focus/focus-policy";
import { startFocusAction } from "@/features/focus/focus-actions";
import { FocusShell } from "./focus-shell";
import { ShieldConfiguration } from "@/components/shield/shield-configuration";
import type { ShieldStatus } from "@/features/shield/shield-service";

export function FocusLauncher({ missions, template, shield, initialError = "" }: { missions: MissionItem[]; template: { workMinutes: number; breakMinutes: number }; shield: ShieldStatus; initialError?: string }) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(missions[0]?.id ?? "");
  const selected = missions.find(mission => mission.id === selectedId);
  const [preset, setPreset] = useState(`${template.workMinutes}/${template.breakMinutes}`);
  const [error, setError] = useState(initialError);
  const [existing, setExisting] = useState("");
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const custom = !FOCUS_PRESETS.some(([work, rest]) => preset === `${work}/${rest}`);
  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const fields = new FormData(event.currentTarget);
    const [work, rest] = preset.split("/").map(Number);
    const plan = custom ? { workMinutes: Number(fields.get("workMinutes")), breakMinutes: Number(fields.get("breakMinutes")) } : { workMinutes: work, breakMinutes: rest };
    busy.current = true; setError(""); setExisting("");
    startTransition(async () => {
      try {
        const result = await startFocusAction({ missionId: selectedId, template: plan });
        if (!result.ok) { setError(result.message); return; }
        if (result.conflict) { setError(result.message); setExisting(result.session.id); return; }
        router.push(`/focus?session=${result.session.id}`);
      } catch { setError("Could not confirm the session. Reload Focus to check the saved state."); }
      finally { busy.current = false; }
    });
  }
  return <FocusShell back={<Link href="/today" className="mission-action">Return to Today</Link>}>
    <section className="mx-auto w-full max-w-xl">
      <p className="font-mono text-[10px] tracking-widest text-primary">MAKE ROOM FOR ONE THING</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">Find your focus<span className="text-primary">.</span></h1>
      <p className="mt-4 text-sm leading-6 text-muted">A short work interval. A proper break. One clear mission.</p>
      {!selected ? <Card className="mt-8 p-6"><h2 className="text-lg font-medium">No pending missions for today.</h2><p className="mt-3 text-sm leading-6 text-muted">Create a small mission on Today, or choose a pending mission from Week.</p><Link href="/today" className="mission-action mt-5 !text-primary">Create a mission on Today</Link><Link href="/week" className="mission-action mt-5 ml-2">Open Week</Link></Card> : <form onSubmit={start} className="mt-8">
        <Card className="p-5 sm:p-6"><p className="font-mono text-[9px] tracking-wider text-primary">{selected.priority === "MUST_DO" ? "YOUR NEXT MUST-DO" : "TODAY’S PENDING MISSION"}</p><h2 className="mt-3 text-xl leading-8 wrap-anywhere font-medium">{selected.title}</h2>{selected.description && <p className="mt-3 line-clamp-3 text-sm leading-6 wrap-anywhere text-muted">{selected.description}</p>}</Card>
        <fieldset disabled={pending} className="mt-6 space-y-5">
          {missions.length > 1 && <label className="field-label">Choose from today’s pending missions<select value={selectedId} onChange={event => setSelectedId(event.target.value)}>{missions.map(mission => <option key={mission.id} value={mission.id}>{mission.priority === "MUST_DO" ? "Must-Do" : "Optional"} · {mission.title}</option>)}</select></label>}
          <label className="field-label">Interval template<select value={custom ? "CUSTOM" : preset} onChange={event => setPreset(event.target.value)}>{FOCUS_PRESETS.map(([work, rest]) => <option key={work} value={`${work}/${rest}`}>{work} / {rest} / {work} minutes</option>)}<option value="CUSTOM">Custom durations</option></select></label>
          {custom && <div className="grid grid-cols-2 gap-4"><label className="field-label">Work minutes<input name="workMinutes" type="number" min={1} max={90} step={1} required defaultValue={template.workMinutes} /></label><label className="field-label">Break minutes<input name="breakMinutes" type="number" min={1} max={30} step={1} required defaultValue={template.breakMinutes} /></label></div>}
          <p className="text-xs leading-6 text-muted">Work → Break → Work. Only acknowledged work is recorded. This template becomes your next default.</p>
          <Button type="submit" className="w-full" disabled={pending}><Play size={16} aria-hidden="true" />{pending ? "Opening Focus…" : "Start Focus"}</Button>
        </fieldset>
      </form>}
      {error && <p role="alert" className="mt-5 text-sm leading-6 text-primary">{error} {existing && <Link className="underline" href={`/focus?session=${existing}`}>Open existing session</Link>}</p>}
      <ShieldConfiguration initial={shield} />
    </section>
  </FocusShell>;
}
