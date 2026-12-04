import { beforeEach, describe, expect, it, vi } from "vitest";
import { createShieldController, shieldErrorMessage, type ShieldBrowser } from "../extension/background/controller";
import { SHIELD_LEASE_MS, SHIELD_RULE_ID_BASE, OVERRIDE_MS, type ShieldState } from "@/features/shield/shield-policy";

let now: number, stored: unknown, rules: unknown[], expired: number | null;
let remote: ShieldState;
let online = true, httpStatus = 200;
const updates = vi.fn();
const acknowledgments: unknown[] = [];
const browser: ShieldBrowser = {
  extensionId: "a".repeat(32), load: async () => structuredClone(stored), store: async value => { stored = structuredClone(value); },
  rules: async () => structuredClone(rules), updateRules: async (remove, add) => { updates(remove, add); rules = [...rules.filter(rule => !remove.includes((rule as { id: number }).id)), ...structuredClone(add)]; },
  schedule: async expiry => { expired = expiry; }, badge: async () => {},
};
const fetchMock: typeof fetch = async (_url, init) => {
  if (!online) throw new Error("offline");
  if (httpStatus !== 200) return new Response("{}", { status: httpStatus });
  if (init?.method === "POST") { acknowledgments.push(JSON.parse(String(init.body))); return Response.json({ ok: true }); }
  return Response.json({ ...remote, issuedAt: now, expiresAt: now + SHIELD_LEASE_MS });
};
const make = () => createShieldController(browser, fetchMock, () => now);
const connect = (controller: ReturnType<typeof make>) => controller.dispatch({ type: "connect", origin: "http://127.0.0.1:3001", token: "a".repeat(43) });
beforeEach(() => {
  now = 1_000_000; stored = undefined; rules = []; expired = null; online = true; httpStatus = 200; updates.mockClear(); acknowledgments.length = 0;
  remote = { protocol: 1, enabled: true, domains: ["reddit.com", "youtube.com"], session: { id: "cm123456789012345678901234", status: "RUNNING", revision: 1 }, version: "a".repeat(64), issuedAt: now, expiresAt: now + SHIELD_LEASE_MS };
});
describe("restart-safe extension reconciliation", () => {
  it("connects with a variable origin, installs rules and only then reports protection", async () => {
    const view = await connect(make());
    expect(view).toMatchObject({ connection: "Connected", protection: "Focus Shield active", origin: "http://127.0.0.1:3001" });
    expect(rules).toHaveLength(2); expect(acknowledgments[0]).toMatchObject({ ruleCount: 2, sessionId: remote.session!.id }); expect(expired).toBe(now + SHIELD_LEASE_MS);
    expect(JSON.stringify(view)).not.toContain("a".repeat(43));
  });
  it("clears old rules for no session, new settings and local disable", async () => {
    const controller = make(); await connect(controller); remote.session = null;
    await controller.dispatch({ type: "sync" }); expect(rules).toEqual([]);
    remote.session = { id: "cm123456789012345678901234", status: "PAUSED", revision: 2 }; remote.domains = ["youtube.com"];
    await controller.dispatch({ type: "sync" }); expect(rules).toHaveLength(1);
    await controller.dispatch({ type: "disable" }); expect(rules).toEqual([]);
    expect(acknowledgments.at(-1)).toMatchObject({ disabled: true, ruleCount: 0 });
    await controller.dispatch({ type: "enable" }); expect(rules).toHaveLength(1);
  });
  it("reconciles a worker/browser restart from storage, without extending an offline lease", async () => {
    await connect(make()); const deadline = expired; now += 45_000; online = false;
    const view = await make().dispatch({ type: "sync" }); expect(view.connection).toBe("Connection lost"); expect(rules).toHaveLength(2); expect(expired).toBe(deadline);
    now += SHIELD_LEASE_MS; await make().dispatch({ type: "sync" }); expect(rules).toEqual([]);
  });
  it("cleans up stale dynamic rules before fetching on restart", async () => {
    await connect(make()); now += SHIELD_LEASE_MS + 1;
    const request: typeof fetch = async () => { expect(rules).toEqual([]); throw new Error("unreachable"); };
    const view = await createShieldController(browser, request, () => now).dispatch({ type: "sync" });
    expect(view.protection).toBe("Lease expired · websites allowed");
  });
  it("retains protection through a brief outage, releases on expiry and restores on reconnection", async () => {
    const controller = make(); await connect(controller); online = false; now += 30_000;
    expect((await controller.dispatch({ type: "sync" })).protection).toBe("Cached protection · not synchronized");
    expect(rules).toHaveLength(2); now += SHIELD_LEASE_MS;
    await controller.dispatch({ type: "sync" }); expect(rules).toEqual([]);
    online = true; await controller.dispatch({ type: "sync" }); expect(rules).toHaveLength(2);
    remote.session = null; await controller.dispatch({ type: "sync" }); expect(rules).toEqual([]);
  });
  it("handles duplicate sync calls without rule churn or duplicate rules", async () => {
    const controller = make(); await connect(controller);
    await Promise.all(Array.from({ length: 8 }, () => controller.dispatch({ type: "sync" })));
    expect(rules).toHaveLength(2); expect(updates).toHaveBeenCalledTimes(1);
  });
  it("compares Chrome's returned rules independently of object/property ordering", async () => {
    const controller = make(); await connect(controller);
    rules = [{ condition: { resourceTypes: ["main_frame"], requestDomains: ["youtube.com"] }, action: { type: "block" }, priority: 1, id: SHIELD_RULE_ID_BASE + 2 }, { priority: 1, id: SHIELD_RULE_ID_BASE + 1, condition: { requestDomains: ["reddit.com"], resourceTypes: ["main_frame"] }, action: { type: "block" } }];
    await controller.dispatch({ type: "sync" }); expect(updates).toHaveBeenCalledTimes(1);
  });
  it("rejects forged messages and invalid authoritative rule objects without installing them", async () => {
    const controller = make(); await expect(controller.dispatch({ type: "rules", rules: [] })).rejects.toThrow();
    const badFetch: typeof fetch = async () => Response.json({ ...remote, domains: ["localhost"] });
    await createShieldController(browser, badFetch, () => now).dispatch({ type: "connect", origin: "http://localhost:3000", token: "a".repeat(43) });
    expect(rules).toEqual([]);
  });
  it("removes rules and credentials immediately on revocation or local disconnect", async () => {
    const controller = make(); await connect(controller); httpStatus = 401;
    const revoked = await controller.dispatch({ type: "sync" }); expect(revoked.paired).toBe(false); expect(rules).toEqual([]);
    httpStatus = 200; await connect(controller); online = false;
    const disconnected = await controller.dispatch({ type: "disconnect" }); expect(disconnected.paired).toBe(false); expect(rules).toEqual([]); expect(JSON.stringify(stored)).not.toContain("a".repeat(43));
  });
  it("keeps paused sessions and interval boundaries protected, including break state", async () => {
    const controller = make(); await connect(controller);
    for (const status of ["PAUSED", "READY", "RUNNING"] as const) {
      remote.session!.status = status; remote.session!.revision++;
      await controller.dispatch({ type: "sync" }); expect(rules).toHaveLength(2);
    }
  });
  it("allows only the selected domain for five minutes and restores it on expiry", async () => {
    const controller = make(); await connect(controller);
    const result = await controller.dispatch({ type: "override", domain: "youtube.com" });
    expect(rules).toHaveLength(1); expect(result.overrides[0]).toEqual({ domain: "youtube.com", until: now + OVERRIDE_MS });
    expect(remote.session!.status).toBe("RUNNING");
    now += OVERRIDE_MS; await make().dispatch({ type: "sync" }); expect(rules).toHaveLength(2);
  });
  it("does not carry an override to another session or accept unselected domains", async () => {
    const controller = make(); await connect(controller);
    await expect(controller.dispatch({ type: "override", domain: "example.com" })).rejects.toThrow();
    await controller.dispatch({ type: "override", domain: "youtube.com" });
    remote.session!.id = "cm223456789012345678901234";
    expect((await controller.dispatch({ type: "sync" })).overrides).toEqual([]); expect(rules).toHaveLength(2);
  });
  it("does not acknowledge active protection if Chrome rejects the rule update", async () => {
    const failing = createShieldController({ ...browser, updateRules: async () => { throw new Error("Chrome rejected rules"); } }, fetchMock, () => now);
    await expect(connect(failing)).rejects.toThrow(); expect(acknowledgments).toEqual([]);
  });
  it("clears corrupted cache, stale rules and a backwards-clock cached lease safely", async () => {
    const controller = make(); await connect(controller); now -= 1000; online = false;
    await make().dispatch({ type: "sync" }); expect(rules).toEqual([]);
    stored = { arbitrary: true }; rules = [{ id: SHIELD_RULE_ID_BASE + 22 }];
    expect((await make().dispatch({ type: "sync" })).paired).toBe(false); expect(rules).toEqual([]);
  });
  it("rejects a resolved update that installed no rules and never acknowledges false protection", async () => {
    const failing = createShieldController({ ...browser, updateRules: async () => {} }, fetchMock, () => now);
    await expect(connect(failing)).rejects.toThrow("read-back differs");
    expect(acknowledgments).toEqual([]);
  });
  it("rejects partial or changed Chrome rule read-back instead of acknowledging the desired count", async () => {
    const failing = createShieldController({ ...browser, updateRules: async (_remove, add) => { rules = add.slice(0, 1); } }, fetchMock, () => now);
    await expect(connect(failing)).rejects.toThrow("read-back differs");
    expect(acknowledgments).toEqual([]);
  });
  it("preserves unrelated dynamic rules during installation, ending, disable and disconnect", async () => {
    const unrelated = { id: 70, priority: 2, action: { type: "allow" }, condition: { requestDomains: ["example.com"], resourceTypes: ["main_frame"] } };
    const unrelatedLowId = { id: 3, priority: 1, action: { type: "block" }, condition: { requestDomains: ["example.net"], resourceTypes: ["main_frame"] } };
    rules = [unrelated, unrelatedLowId];
    const controller = make();
    expect((await connect(controller)).installedRuleCount).toBe(2);
    expect(rules).toHaveLength(4);
    remote.session = null;
    expect((await controller.dispatch({ type: "sync" })).installedRuleCount).toBe(0);
    await controller.dispatch({ type: "disable" });
    await controller.dispatch({ type: "disconnect" });
    expect(rules).toEqual([unrelated, unrelatedLowId]);
    expect(updates.mock.calls.flatMap(call => call[0])).not.toContain(70);
    expect(updates.mock.calls.flatMap(call => call[0])).not.toContain(3);
  });
  it("migrates recognizable v1 rules without broad deletion or duplicate legacy protection", async () => {
    rules = [{ id: 1, priority: 1, action: { type: "block" }, condition: { requestDomains: ["youtube.com"], resourceTypes: ["main_frame"] } }];
    const controller = make();
    expect((await connect(controller)).installedRuleCount).toBe(2);
    expect(rules.map(rule => (rule as { id: number }).id)).toEqual([SHIELD_RULE_ID_BASE + 1, SHIELD_RULE_ID_BASE + 2]);
    remote.session = null;
    await controller.dispatch({ type: "sync" }); expect(rules).toEqual([]);
  });
  it("logs selected domains, active state and Chrome confirmation without pairing secrets", async () => {
    const diagnostic = vi.fn();
    await connect(createShieldController({ ...browser, diagnostic }, fetchMock, () => now));
    expect(diagnostic).toHaveBeenCalledWith("info", "Authoritative NEXUS state received", expect.objectContaining({ sessionOpen: true, selectedDomains: ["reddit.com", "youtube.com"] }));
    expect(diagnostic).toHaveBeenCalledWith("info", "Blocking rules confirmed by getDynamicRules", { installedRuleCount: 2 });
    expect(JSON.stringify(diagnostic.mock.calls)).not.toContain("a".repeat(43));
    expect(shieldErrorMessage(new Error(`Rejected Bearer ${"a".repeat(43)}`))).not.toContain("a".repeat(43));
  });
  it("logs Chrome API rejection details and exposes no successful receipt", async () => {
    const diagnostic = vi.fn();
    const failing = createShieldController({ ...browser, diagnostic, updateRules: async () => { throw new Error("Rule with id 1000001 has an invalid condition"); } }, fetchMock, () => now);
    await expect(connect(failing)).rejects.toThrow("invalid condition");
    expect(diagnostic).toHaveBeenCalledWith("error", "Chrome blocking rule installation failed", { message: "Rule with id 1000001 has an invalid condition" });
    expect(acknowledgments).toEqual([]);
  });
});
