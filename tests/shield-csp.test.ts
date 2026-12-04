import { build } from "esbuild";
import { Script } from "node:vm";
import { expect, it, vi } from "vitest";
import { buildShieldRules, SHIELD_LEASE_MS, SHIELD_RULE_ID_BASE } from "@/features/shield/shield-policy";

it("boots the actual worker bundle with eval forbidden and never probes Function", async () => {
  const output = await build({ entryPoints: ["extension/background/service-worker.ts"], bundle: true, write: false, format: "iife", platform: "browser", target: "chrome120" });
  let evalAttempts = 0;
  const error = vi.fn();
  const fetchMock = vi.fn(async () => { throw new Error("No network access in CSP bootstrap test."); });
  const onStartup = vi.fn(), onAlarm = vi.fn(), onMessage = vi.fn();
  const chrome = {
    runtime: { id: "a".repeat(32), getURL: (path: string) => `chrome-extension://${"a".repeat(32)}/${path}`, onStartup: { addListener: onStartup }, onInstalled: { addListener: vi.fn() }, onMessage: { addListener: onMessage } },
    storage: { local: { setAccessLevel: async () => {}, get: async () => ({}), set: async () => {} } },
    declarativeNetRequest: { getDynamicRules: async () => [], updateDynamicRules: async () => {} },
    alarms: { get: async () => undefined, create: async () => {}, clear: async () => {}, onAlarm: { addListener: onAlarm } },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
  };
  new Script(output.outputFiles[0].text).runInNewContext({ chrome, URL, AbortSignal, Response, fetch: fetchMock,
    console: { error, info: vi.fn() }, Function: function () { evalAttempts++; throw new Error("CSP forbids eval"); } }, { contextCodeGeneration: { strings: false, wasm: false } });
  await new Promise(resolve => setImmediate(resolve));
  expect(evalAttempts).toBe(0); expect(error).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled();
  expect(onStartup).toHaveBeenCalledOnce(); expect(onAlarm).toHaveBeenCalledOnce(); expect(onMessage).toHaveBeenCalledOnce();
});

it("runs the paired worker through Chrome update/read-back, popup diagnostics and session release under MV3 CSP", async () => {
  const output = await build({ entryPoints: ["extension/background/service-worker.ts"], bundle: true, write: false, format: "iife", platform: "browser", target: "chrome120" });
  const id = "a".repeat(32), origin = "http://127.0.0.1:3001", secret = "s".repeat(43);
  let stored: unknown = { connection: { origin, token: secret }, cache: null, overrides: [], disabled: false, connectionLost: false, error: "" };
  let rules: ReturnType<typeof buildShieldRules> = [];
  let session: { id: string; status: string; revision: number } | null = { id: "cm123456789012345678901234", status: "RUNNING", revision: 1 };
  const receipts: unknown[] = [];
  const info = vi.fn(), error = vi.fn(), listener = vi.fn();
  const update = vi.fn(async ({ removeRuleIds, addRules }: { removeRuleIds: number[]; addRules: ReturnType<typeof buildShieldRules> }) => {
    rules = [...rules.filter(rule => !removeRuleIds.includes(rule.id)), ...structuredClone(addRules)];
  });
  const readBack = vi.fn(async () => structuredClone(rules));
  const chromeMock = {
    runtime: { id, getURL: (path: string) => `chrome-extension://${id}/${path}`, onStartup: { addListener: vi.fn() }, onInstalled: { addListener: vi.fn() }, onMessage: { addListener: listener } },
    storage: { local: { setAccessLevel: async () => {}, get: async () => ({ shield: structuredClone(stored) }), set: async (value: { shield: unknown }) => { stored = structuredClone(value.shield); } } },
    declarativeNetRequest: { getDynamicRules: readBack, updateDynamicRules: update },
    alarms: { get: async () => ({}), create: async () => {}, clear: async () => {}, onAlarm: { addListener: vi.fn() } },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
  };
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    expect(url).toBe(`${origin}/api/focus-shield`);
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${secret}`, "X-Nexus-Extension": id });
    if (init.method === "POST") { receipts.push(JSON.parse(String(init.body))); return Response.json({ ok: true }); }
    const now = Date.now();
    return Response.json({ protocol: 1, enabled: true, domains: ["youtu.be", "youtube.com"], session, version: "a".repeat(64), issuedAt: now, expiresAt: now + SHIELD_LEASE_MS });
  });
  new Script(output.outputFiles[0].text).runInNewContext({ chrome: chromeMock, URL, AbortSignal, Response, fetch: fetchMock, console: { info, error },
    Function: function () { throw new Error("CSP forbids eval"); } }, { contextCodeGeneration: { strings: false, wasm: false } });
  await vi.waitFor(() => expect(receipts).toHaveLength(1));
  expect(update).toHaveBeenCalledOnce();
  expect(readBack.mock.calls.length).toBeGreaterThan(2);
  expect(rules).toEqual([
    { id: SHIELD_RULE_ID_BASE + 1, priority: 1, action: { type: "block" }, condition: { requestDomains: ["youtu.be"], resourceTypes: ["main_frame"] } },
    { id: SHIELD_RULE_ID_BASE + 2, priority: 1, action: { type: "block" }, condition: { requestDomains: ["youtube.com"], resourceTypes: ["main_frame"] } },
  ]);
  const onMessage = listener.mock.calls[0][0] as (input: unknown, sender: unknown, respond: (result: { ok: boolean; value: { installedRuleCount: number } }) => void) => boolean;
  async function popupStatus() {
    return new Promise<{ ok: boolean; value: { installedRuleCount: number } }>(resolve => {
      expect(onMessage({ type: "status" }, { id, url: `chrome-extension://${id}/popup/popup.html` }, resolve)).toBe(true);
    });
  }
  for (const status of ["PAUSED", "READY", "RUNNING"]) {
    session!.status = status;
    expect((await popupStatus()).value.installedRuleCount).toBe(2);
  }
  session = null;
  expect((await popupStatus()).value.installedRuleCount).toBe(0);
  expect(rules).toEqual([]);
  expect(error).not.toHaveBeenCalled();
  expect(JSON.stringify(info.mock.calls)).not.toContain(secret);
});
