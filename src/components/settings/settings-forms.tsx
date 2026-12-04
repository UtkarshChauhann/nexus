"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CATEGORY_LABELS } from "@/features/missions/mission-schemas";
import { FOCUS_PRESETS } from "@/features/focus/focus-policy";
import { DEFAULT_RECOVERY } from "@/features/recovery/recovery-schemas";
import type { createSettingsService } from "@/features/settings/settings-service";
import type { SettingsUpdate } from "@/features/settings/settings-schemas";
import { saveSettingsAction } from "@/features/settings/settings-actions";

type Settings = Awaited<ReturnType<ReturnType<typeof createSettingsService>["get"]>>;

function SettingsForm({ title, description, collect, children }: {
  title: string; description: string; collect: (data: FormData) => SettingsUpdate; children: ReactNode;
}) {
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const input = collect(new FormData(event.currentTarget));
    busy.current = true; setError(""); setMessage("");
    startTransition(async () => {
      try {
        const result = await saveSettingsAction(input);
        if (result.ok) setMessage(result.message); else setError(result.message);
      } catch { setError("Could not confirm the save. Your entries are kept; retry or refresh to check."); }
      finally { busy.current = false; }
    });
  }
  return <Card className="min-w-0 p-5 sm:p-6"><form onSubmit={save}>
    <fieldset disabled={pending} className="min-w-0 space-y-5"><legend className="text-lg font-medium">{title}</legend>
      <p className="text-sm leading-6 text-muted">{description}</p>{children}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : `Save ${title.toLowerCase()}`}</Button>
    </fieldset>
    {error && <p role="alert" className="mt-4 text-sm leading-6 wrap-anywhere text-primary">{error}</p>}
    <p role="status" className={message ? "mt-4 text-sm leading-6 text-success" : "sr-only"}>{message}</p>
  </form></Card>;
}

export function SettingsForms({ initial }: { initial: Settings }) {
  const [focus, setFocus] = useState(initial.focus);
  const [preset, setPreset] = useState(FOCUS_PRESETS.some(([work, rest]) => work === initial.focus.workMinutes && rest === initial.focus.breakMinutes) ? `${initial.focus.workMinutes}/${initial.focus.breakMinutes}` : "CUSTOM");
  // Older valid configurations can contain fewer missions; editing defaults restores three.
  const recovery = [...initial.recovery, ...DEFAULT_RECOVERY.slice(initial.recovery.length)];
  return <div className="space-y-6">
    <SettingsForm title="Focus defaults" description="Work → Break → Work. New sessions only. The launcher can also save your next default; active session snapshots stay unchanged."
      collect={data => ({ section: "focus", value: { workMinutes: Number(data.get("workMinutes")), breakMinutes: Number(data.get("breakMinutes")) } })}>
      <label className="field-label">Interval preset<select value={preset} onChange={event => {
        setPreset(event.target.value);
        if (event.target.value === "CUSTOM") return;
        const [workMinutes, breakMinutes] = event.target.value.split("/").map(Number); setFocus({ workMinutes, breakMinutes });
      }}><option value="CUSTOM">Custom durations — edit minutes below</option>{FOCUS_PRESETS.map(([work, rest]) => <option key={work} value={`${work}/${rest}`}>{work} / {rest} / {work} minutes</option>)}</select></label>
      <div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Work minutes (each interval)<input name="workMinutes" type="number" required min={1} max={90} step={1} value={Number.isNaN(focus.workMinutes) ? "" : focus.workMinutes} onChange={event => { setPreset("CUSTOM"); setFocus({ ...focus, workMinutes: event.target.valueAsNumber }); }} /></label>
        <label className="field-label">Break minutes<input name="breakMinutes" type="number" required min={1} max={30} step={1} value={Number.isNaN(focus.breakMinutes) ? "" : focus.breakMinutes} onChange={event => { setPreset("CUSTOM"); setFocus({ ...focus, breakMinutes: event.target.valueAsNumber }); }} /></label></div>
    </SettingsForm>
    <SettingsForm title="XP rewards" description="Whole numbers from 0 to 10,000 per mission completion. Existing awards and their reversals keep their original amounts."
      collect={data => ({ section: "rewards", value: Object.fromEntries(Object.keys(CATEGORY_LABELS).map(key => [key, Number(data.get(key))])) as Settings["rewards"] })}>
      <div className="grid gap-4 sm:grid-cols-2">{Object.entries(CATEGORY_LABELS).map(([key, label]) => <label key={key} className="field-label">{label}<input name={key} type="number" required min={0} max={10000} step={1} defaultValue={initial.rewards[key as keyof typeof CATEGORY_LABELS]} /></label>)}</div>
    </SettingsForm>
    <SettingsForm title="Recovery defaults" description="Three small Must-Do templates for future Save My Day previews. Existing recovery plans are unchanged. Review your preview before activating it."
      collect={data => ({ section: "recovery", value: [0, 1, 2].map(index => ({ title: String(data.get(`title-${index}`)), category: String(data.get(`category-${index}`)) as keyof typeof CATEGORY_LABELS, estimatedMinutes: Number(data.get(`minutes-${index}`)) })) })}>
      {recovery.map((mission, index) => <fieldset key={index} className="min-w-0 space-y-3 rounded-lg border border-border p-4"><legend className="px-2 text-sm text-primary">Mission {index + 1}</legend>
        <label className="field-label">Title<input name={`title-${index}`} required maxLength={120} defaultValue={mission.title} /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Category<select name={`category-${index}`} defaultValue={mission.category}>{Object.entries(CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label className="field-label">Duration (minutes)<input name={`minutes-${index}`} type="number" required min={1} max={480} step={1} defaultValue={mission.estimatedMinutes} /></label></div>
      </fieldset>)}
    </SettingsForm>
  </div>;
}
