import { createShieldController, shieldErrorMessage } from "./controller";
import { SHIELD_SYNC_SECONDS } from "../../src/features/shield/shield-policy";

const controller = createShieldController({
  extensionId: chrome.runtime.id,
  diagnostic: (level, event, details) => { console[level === "error" ? "error" : "info"](`[NEXUS Focus Shield] ${event}`, details); },
  load: async () => (await chrome.storage.local.get("shield")).shield,
  store: async shield => { await chrome.storage.local.set({ shield }); },
  rules: () => chrome.declarativeNetRequest.getDynamicRules(),
  updateRules: (removeRuleIds, addRules) => chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: addRules as chrome.declarativeNetRequest.Rule[] }),
  badge: async text => { await chrome.action.setBadgeText({ text }); await chrome.action.setBadgeBackgroundColor({ color: "#65558f" }); },
  schedule: async expiry => {
    if (!(await chrome.alarms.get("nexus-sync"))) await chrome.alarms.create("nexus-sync", { periodInMinutes: SHIELD_SYNC_SECONDS / 60 });
    if (expiry === null) await chrome.alarms.clear("nexus-expiry");
    else await chrome.alarms.create("nexus-expiry", { when: Math.max(Date.now() + SHIELD_SYNC_SECONDS * 1000, expiry) });
  },
});
async function reconcile() {
  try { await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }); await controller.dispatch({ type: "sync" }); }
  catch (error) { await chrome.action.setBadgeText({ text: "ERR" }); console.error("[NEXUS Focus Shield] Protection unconfirmed:", shieldErrorMessage(error)); }
}
// Register listeners synchronously; Chrome can suspend/restart this worker at any time.
chrome.runtime.onStartup.addListener(() => { void reconcile(); });
chrome.runtime.onInstalled.addListener(() => { void reconcile(); });
chrome.alarms.onAlarm.addListener(alarm => { if (["nexus-sync", "nexus-expiry"].includes(alarm.name)) void reconcile(); });
chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL("popup/popup.html")) return false;
  controller.dispatch(message).then(value => respond({ ok: true, value })).catch(error => {
    const detail = shieldErrorMessage(error);
    console.error("[NEXUS Focus Shield] Popup request failed:", detail);
    respond({ ok: false, message: `Protection unconfirmed: ${detail}` });
  });
  return true;
});
void reconcile();
