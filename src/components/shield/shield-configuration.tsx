"use client";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { Shield } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { normalizeDomain, SHIELD_PRESETS, type PresetId } from "@/features/shield/shield-policy";
import { pairShieldAction, revokeShieldAction, saveShieldAction } from "@/features/shield/shield-actions";
import type { ShieldStatus } from "@/features/shield/shield-service";
import { useShieldStatus } from "./use-shield-status";

export function ShieldConfiguration({ initial }: { initial: ShieldStatus }) {
  const { status, refresh } = useShieldStatus(initial);
  const [preferences, setPreferences] = useState(initial.preferences);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pairing, setPairing] = useState<{ secret: string; origin: string } | null>(null);
  const [pending, transition] = useTransition();
  const [expanded, setExpanded] = useState(false);
  const sectionId = useId();
  const guard = useRef(false);
  function run(operation: () => Promise<void>) {
    if (guard.current) return;
    guard.current = true; setError(""); setNotice("");
    transition(async () => { try { await operation(); await refresh(); } catch { setError("The Shield change was not confirmed. Retry or reload; your focus timer is unaffected."); } finally { guard.current = false; } });
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(async () => { const result = await saveShieldAction(preferences); if (!result.ok) setError(result.message); else setNotice("Preferences saved. The paired extension reconciles within about 30 seconds; use Sync now in its popup for an immediate check."); });
  }
  function addDomain() {
    setError("");
    try {
      const domain = normalizeDomain(custom);
      const existing = [...preferences.customDomains, ...preferences.presetIds.flatMap(id => [...SHIELD_PRESETS[id].domains])];
      if (existing.some(value => domain === value || domain.endsWith(`.${value}`) || value.endsWith(`.${domain}`))) { setError("This domain is already selected or covered by another selection."); return; }
      if (preferences.customDomains.length >= 40) { setError("Add at most 40 custom domains."); return; }
      setPreferences(value => ({ ...value, customDomains: [...value.customDomains, domain] })); setCustom("");
    } catch (error) { setError(error instanceof Error ? error.message : "Enter a valid public domain."); }
  }
  function pair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = new FormData(event.currentTarget).get("extensionId");
    run(async () => { const result = await pairShieldAction(id); if (!result.ok) setError(result.message); else { setPairing(result.value); setNotice("Pairing replaced. Copy this secret into your extension popup. It is shown only here and is not stored as plaintext in NEXUS."); } });
  }
  return <Card className="mt-8 p-5 sm:p-6">
    <h2 className="flex items-center gap-2 text-sm font-medium"><Shield size={16} className="text-primary" aria-hidden="true" /> Focus Shield <span className="ml-auto font-mono text-[9px] text-muted">OPTIONAL</span></h2>
    <p className="mt-3 text-xs leading-6 text-muted">{status?.connection ?? "Connection unconfirmed"} · {status?.protection ?? "Protection unconfirmed"}</p>
    <p className="mt-2 text-[11px] leading-6 text-muted">Applies in the paired Chrome/Edge profile. Work, breaks and pauses stay protected while the session is open. Focus works without this extension.</p>
    <button type="button" className="mt-3 min-h-11 rounded py-3 text-left text-xs text-primary" aria-expanded={expanded} aria-controls={sectionId} onClick={() => setExpanded(value => !value)}>Configure websites and extension</button>
    <div id={sectionId} hidden={!expanded}>
      <form onSubmit={save} className="mt-3 space-y-4">
        <fieldset disabled={pending} className="space-y-3">
          <label className="flex min-h-11 items-center gap-3 text-xs"><input type="checkbox" className="size-4 accent-primary" checked={preferences.enabled} onChange={event => setPreferences(value => ({ ...value, enabled: event.target.checked }))} /> Enable Focus Shield</label>
          <div className="grid grid-cols-2 gap-2">{Object.entries(SHIELD_PRESETS).map(([id, preset]) => <label key={id} className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" className="size-4 accent-primary" checked={preferences.presetIds.includes(id as PresetId)} onChange={event => setPreferences(value => ({ ...value, presetIds: event.target.checked ? [...value.presetIds, id as PresetId] : value.presetIds.filter(item => item !== id) }))} />{preset.label}</label>)}</div>
          <div className="flex flex-wrap items-end gap-2"><label className="field-label min-w-0 flex-1">Custom domain<input value={custom} onChange={event => setCustom(event.target.value)} placeholder="example.com" maxLength={300} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); addDomain(); } }} /></label><button type="button" className="mission-action" onClick={addDomain}>Add domain</button></div>
          {!!preferences.customDomains.length && <ul className="space-y-2">{preferences.customDomains.map(domain => <li key={domain} className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs"><span className="min-w-0 wrap-anywhere font-mono">{domain}</span><button type="button" className="mission-action" aria-label={`Remove ${domain}`} onClick={() => setPreferences(value => ({ ...value, customDomains: value.customDomains.filter(item => item !== domain) }))}>Remove</button></li>)}</ul>}
          <p className="text-[11px] leading-6 text-muted">Selections include exact hostnames and their subdomains. All sites are optional. Local addresses, IPs, duplicate/overlapping domains and public suffixes are rejected. Add/remove changes take effect after saving.</p>
        </fieldset>
        <Button disabled={pending} type="submit">{pending ? "Saving…" : "Save Shield preferences"}</Button>
      </form>
      <div className="mt-6 border-t border-border pt-5"><h3 className="text-xs font-medium">Connect the unpacked extension</h3><p className="mt-2 text-[11px] leading-6 text-muted">Run <code>npm run extension:build</code>. In Chrome/Edge extensions, enable Developer Mode and load the project’s <code>extension/dist</code> folder. Open its popup, copy its extension ID below, then generate a pairing secret. The popup also provides Sync now, Disable and five-minute website overrides.</p>
        <form onSubmit={pair} className="mt-4 space-y-3"><label className="field-label">Approved extension ID<input name="extensionId" required pattern="[a-p]{32}" minLength={32} maxLength={32} autoComplete="off" disabled={pending} defaultValue={initial.extensionId ?? ""} /></label><Button disabled={pending} type="submit">Generate / replace pairing</Button></form>
        {pairing && <div className="mt-4 rounded-lg border border-primary/25 p-3"><p className="text-xs leading-6 text-muted">NEXUS origin: <code>{pairing.origin}</code></p><label className="field-label mt-3">One-time pairing secret<input readOnly value={pairing.secret} spellCheck={false} autoComplete="off" /></label><div className="mt-3 flex flex-wrap gap-2"><button className="mission-action" type="button" onClick={() => { void navigator.clipboard.writeText(pairing.secret).then(() => setNotice("Pairing secret copied.")).catch(() => setError("Clipboard unavailable. Select and copy the secret manually.")); }}>Copy secret</button><button className="mission-action" type="button" onClick={() => setPairing(null)}>Hide secret</button></div></div>}
        {status?.paired && <><p className="mt-3 text-[11px] leading-6 wrap-anywhere text-muted">Paired origin: {status.pairedOrigin}. A changed NEXUS port requires pairing again.</p><button type="button" className="mission-action mt-3" disabled={pending} onClick={() => run(async () => { const result = await revokeShieldAction(); if (!result.ok) setError(result.message); else { setPairing(null); setNotice("Pairing revoked. Connected extensions clear on their next sync; disconnected cached rules expire with their lease. Disable in the popup for immediate local release."); } })}>Revoke extension pairing</button></>}
      </div>
      <p className="mt-4 text-[11px] leading-6 text-muted">Connection loss retains the last valid protection for up to a two-minute lease, checked on worker wakes/alarms. Chrome may delay alarms, particularly during sleep. No strict wall-clock expiry is guaranteed by the browser. Disable the extension or use its popup to release immediately.</p>
    </div>
    {error && <p role="alert" className="mt-4 text-xs leading-6 text-primary">{error}</p>}
    <p role="status" className={notice ? "mt-4 text-xs leading-6 text-success" : "sr-only"}>{notice}</p>
  </Card>;
}
