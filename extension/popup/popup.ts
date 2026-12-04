import type { ShieldPopupStatus } from "../background/controller";

function element<T extends HTMLElement>(id: string) {
  const found = document.getElementById(id);
  if (!found) throw new Error("Missing popup element.");
  return found as T;
}
const origin = element<HTMLInputElement>("origin"), token = element<HTMLInputElement>("token"), domain = element<HTMLSelectElement>("domain");
let status: ShieldPopupStatus | null = null;
let busy = false;
element("extension-id").textContent = chrome.runtime.id;
async function command(input: unknown) {
  if (busy) return;
  busy = true;
  for (const button of document.querySelectorAll<HTMLButtonElement>("button")) button.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage(input) as { ok: true; value: ShieldPopupStatus } | { ok: false; message: string };
    if (!result.ok) throw new Error(result.message);
    status = result.value;
    token.value = "";
    element("connection").textContent = status.connection;
    element("protection").textContent = status.protection;
    element("rule-count").textContent = `Blocking rules installed: ${status.installedRuleCount}`;
    element("error").textContent = status.error;
    if (status.origin) origin.value = status.origin;
    element("lease").textContent = status.leaseUntil ? `Local lease until ${new Date(status.leaseUntil).toLocaleTimeString()}. Chrome can delay expiry alarms; Sync now or Disable blocking takes effect on request.` : "No active protection lease.";
    const selected = domain.value;
    domain.replaceChildren(...status.domains.map(value => { const option = document.createElement("option"); option.value = value; option.textContent = value; return option; }));
    if (status.domains.includes(selected)) domain.value = selected;
    element("overrides").replaceChildren(...status.overrides.map(item => { const li = document.createElement("li"); li.textContent = `${item.domain} allowed until ${new Date(item.until).toLocaleTimeString()}`; return li; }));
    element("toggle").textContent = status.disabled ? "Enable blocking" : "Disable blocking";
  } catch (error) {
    element("protection").textContent = "Protection unconfirmed";
    element("rule-count").textContent = "Blocking rules installed: unconfirmed";
    element("error").textContent = error instanceof Error ? error.message : "The extension could not confirm protection. Disable it in browser settings if necessary.";
  }
  finally {
    busy = false;
    for (const button of document.querySelectorAll<HTMLButtonElement>("button")) button.disabled = false;
    element<HTMLButtonElement>("override").disabled = !status?.paired || !status.sessionOpen || status.disabled || !domain.options.length;
    element<HTMLButtonElement>("return").disabled = !status?.origin;
  }
}
element<HTMLFormElement>("pair").addEventListener("submit", event => { event.preventDefault(); void command({ type: "connect", origin: origin.value, token: token.value }); });
element("sync").addEventListener("click", () => { void command({ type: "sync" }); });
element("toggle").addEventListener("click", () => { void command({ type: status?.disabled ? "enable" : "disable" }); });
element("disconnect").addEventListener("click", () => { void command({ type: "disconnect" }); });
element("override").addEventListener("click", () => { void command({ type: "override", domain: domain.value }); });
element("return").addEventListener("click", () => { if (status?.origin) void chrome.tabs.create({ url: `${status.origin}/focus` }); });
void command({ type: "status" });
