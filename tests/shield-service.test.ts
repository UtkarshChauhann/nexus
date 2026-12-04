import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createShieldService, sameOriginAppRequest, type ShieldContext } from "@/features/shield/shield-service";
import { createShieldHandlers } from "@/features/shield/shield-http";
import { createMissionService } from "@/features/missions/mission-service";
import { createFocusService } from "@/features/focus/focus-service";
import { temporaryDatabase } from "./database";
import { createShieldController } from "../extension/background/controller";
import { buildShieldRules } from "@/features/shield/shield-policy";

vi.mock("server-only", () => ({}));
const fixture = temporaryDatabase(); const { db } = fixture;
let now = new Date("2026-10-28T10:00:00Z");
const shield = createShieldService(db, () => new Date(now));
const focus = createFocusService(db, () => new Date(now));
const missions = createMissionService(db);
const handlers = createShieldHandlers(shield);
const id = "a".repeat(32), origin = "http://127.0.0.1:3001";
let context: ShieldContext;
async function pair() {
  const pairing = await shield.pair(id, origin);
  context = { origin, extensionId: id, token: pairing.secret, browserOrigin: `chrome-extension://${id}` };
  return pairing;
}
const request = (method = "GET", extra: Record<string, string> = {}, body?: unknown) => new Request(`${origin}/api/focus-shield`, { method, headers: { Host: "127.0.0.1:3001", Origin: `chrome-extension://${id}`, Authorization: `Bearer ${context.token}`, "X-Nexus-Extension": id, ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...extra }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
beforeAll(() => fixture.migrate());
beforeEach(async () => { now = new Date("2026-10-28T10:00:00Z"); await fixture.reset(); await pair(); });
afterAll(() => fixture.close());
describe("authorized, server-authoritative Focus Shield", () => {
  it("installs and reads back YouTube rules from authenticated HTTP state through work, break, pause and end", async () => {
    await shield.save({ enabled: true, presetIds: ["YOUTUBE"], customDomains: [] });
    const mission = await missions.create({ title: "Shield integration", category: "DSA", priority: "MUST_DO", dateKey: "2026-10-28", estimatedMinutes: 20 });
    let session = (await focus.start({ missionId: mission.id, template: { workMinutes: 1, breakMinutes: 1 } })).session;
    const ownerId = "123e4567-e89b-42d3-a456-426614174000";
    const transition = () => ({ id: session.id, ownerId, revision: session.revision });
    let stored: unknown;
    let installed: ReturnType<typeof buildShieldRules> = [];
    const localHttp: typeof fetch = async (url, init) => {
      const request = new Request(url, init);
      request.headers.set("Host", "127.0.0.1:3001");
      request.headers.set("Origin", `chrome-extension://${id}`);
      return request.method === "POST" ? handlers.POST(request) : handlers.GET(request);
    };
    const controller = createShieldController({ extensionId: id, load: async () => stored,
      store: async value => { stored = structuredClone(value); }, rules: async () => structuredClone(installed),
      updateRules: async (remove, add) => { installed = [...installed.filter(rule => !remove.includes(rule.id)), ...structuredClone(add)]; },
      schedule: async () => {}, badge: async () => {} }, localHttp, () => now.getTime());
    expect((await controller.dispatch({ type: "connect", origin, token: context.token })).installedRuleCount).toBe(2);
    expect(installed.map(rule => rule.condition.requestDomains[0])).toEqual(["youtu.be", "youtube.com"]);
    session = await focus.recover({ id: session.id, ownerId });
    expect((await controller.dispatch({ type: "sync" })).installedRuleCount).toBe(2);
    for (let index = 0; index < 12; index++) { now = new Date(now.getTime() + 5000); session = await focus.checkpoint(transition()); }
    session = await focus.next(transition());
    expect(session.currentIntervalIndex).toBe(1);
    expect((await controller.dispatch({ type: "sync" })).installedRuleCount).toBe(2);
    session = await focus.pause(transition());
    expect((await controller.dispatch({ type: "sync" })).installedRuleCount).toBe(2);
    expect((await shield.status()).active).toBe(true);
    await focus.end(transition());
    expect((await controller.dispatch({ type: "sync" })).installedRuleCount).toBe(0);
    expect(installed).toEqual([]);
    expect(await db.xpTransaction.count()).toBe(0);
    expect((await db.mission.findUniqueOrThrow({ where: { id: mission.id } })).status).toBe("PENDING");
  });
  it("starts disabled with every website optional and exposes no secret/hash", async () => {
    const status = await shield.status();
    expect(status.preferences).toEqual({ enabled: false, presetIds: [], customDomains: [] });
    expect(JSON.stringify(status)).not.toContain(context.token);
    const state = await shield.state(context);
    expect(Object.keys(state).sort()).toEqual(["domains", "enabled", "expiresAt", "issuedAt", "protocol", "session", "version"]);
    expect(state.expiresAt - state.issuedAt).toBe(120_000);
  });
  it("normalizes persistent settings and rejects unsupported data without touching focus/XP", async () => {
    await shield.save({ enabled: true, presetIds: ["YOUTUBE"], customDomains: [" HTTPS://EXAMPLE.COM/ "] });
    expect((await shield.state(context)).domains).toEqual(["example.com", "youtu.be", "youtube.com"]);
    await expect(shield.save({ enabled: true, presetIds: [], customDomains: ["localhost"] })).rejects.toThrow();
    expect(await db.focusSession.count()).toBe(0); expect(await db.xpTransaction.count()).toBe(0);
  });
  it("keeps optional Shield configuration corruption from preventing Focus and requires an explicit repair", async () => {
    await db.appSettings.update({ where: { id: 1 }, data: { focusShield: { malformed: true } } });
    expect((await shield.status()).protection).toContain("Invalid Shield configuration");
    expect((await db.appSettings.findUniqueOrThrow({ where: { id: 1 } })).focusShield).toEqual({ malformed: true });
    await expect(shield.state(context)).rejects.toThrow();
    await shield.save({ enabled: false, presetIds: [], customDomains: [] });
    expect((await shield.status()).protection).toBe("Disabled in NEXUS");
  });
  it("rejects incomplete protection reports and reports explicit overrides accurately", async () => {
    await shield.save({ enabled: true, presetIds: ["YOUTUBE"], customDomains: [] });
    const mission = await missions.create({ title: "Protected mission", category: "DSA", priority: "MUST_DO", dateKey: "2026-10-28", estimatedMinutes: 20 });
    await focus.start({ missionId: mission.id });
    const state = await shield.state(context);
    const receipt = { version: state.version, sessionId: state.session!.id, ruleCount: 1, overrideCount: 0, disabled: false };
    await expect(shield.acknowledge(context, receipt)).rejects.toThrow("Incomplete");
    await shield.acknowledge(context, { ...receipt, overrideCount: 1 });
    expect((await shield.status()).protection).toBe("Temporary override active");
  });
  it("stores only a random secret hash and revokes/rotates pairing", async () => {
    const settings = await db.appSettings.findUniqueOrThrow({ where: { id: 1 } });
    expect(JSON.stringify(settings.shieldPairing)).not.toContain(context.token);
    const old = { ...context }; const replacement = await pair(); expect(replacement.secret).not.toBe(old.token);
    await expect(shield.state(old)).rejects.toMatchObject({ status: 401 });
    await shield.revoke(); await expect(shield.state(context)).rejects.toMatchObject({ status: 401 });
  });
  it("binds authentication to the approved ID, origin/port and browser Origin", async () => {
    for (const extra of [{ token: "b".repeat(43) }, { extensionId: "b".repeat(32) }, { origin: "http://127.0.0.1:3000" }, { browserOrigin: "http://evil.com" }, { browserOrigin: "null" }]) await expect(shield.state({ ...context, ...extra })).rejects.toMatchObject({ status: 401 });
    // Privileged extension GETs may omit Origin; the secret plus explicit ID remain required.
    expect((await shield.state({ ...context, browserOrigin: null })).protocol).toBe(1);
    await expect(shield.pair("invalid", origin)).rejects.toThrow(); await expect(shield.pair(id, "http://evil.com")).rejects.toThrow();
  });
  it("keeps open paused/work/break/READY sessions active and stops on overall end", async () => {
    await shield.save({ enabled: true, presetIds: ["YOUTUBE"], customDomains: [] });
    const mission = await missions.create({ title: "Protected mission", category: "DSA", priority: "MUST_DO", dateKey: "2026-10-28", estimatedMinutes: 20 });
    let session = (await focus.start({ missionId: mission.id, template: { workMinutes: 1, breakMinutes: 1 } })).session;
    const ownerId = "123e4567-e89b-42d3-a456-426614174000";
    const transition = () => ({ id: session.id, ownerId, revision: session.revision });
    expect((await shield.state(context)).session?.status).toBe("PAUSED");
    session = await focus.recover({ id: session.id, ownerId });
    const version = (await shield.state(context)).version;
    for (let index = 0; index < 12; index++) { now = new Date(now.getTime() + 5000); session = await focus.checkpoint(transition()); }
    expect((await shield.state(context)).session?.status).toBe("READY");
    session = await focus.next(transition()); expect(session.currentIntervalIndex).toBe(1);
    expect((await shield.state(context)).version).toBe(version); // Heartbeat revisions don't falsely invalidate protection receipts.
    session = await focus.pause(transition()); expect((await shield.state(context)).session?.status).toBe("PAUSED");
    await focus.end(transition()); expect((await shield.state(context)).session).toBeNull();
    expect(await db.xpTransaction.count()).toBe(0); expect((await db.mission.findUniqueOrThrow({ where: { id: mission.id } })).status).toBe("PENDING");
    expect(await db.distraction.count()).toBe(0);
  });
  it("keeps Shield eligible throughout background study with throttled page heartbeats", async () => {
    await shield.save({ enabled: true, presetIds: ["YOUTUBE"], customDomains: [] });
    const mission = await missions.create({ title: "Background study", category: "DSA", priority: "MUST_DO", dateKey: "2026-10-28", estimatedMinutes: 20 });
    let session = (await focus.start({ missionId: mission.id, template: { workMinutes: 20, breakMinutes: 5 } })).session;
    const ownerId = "123e4567-e89b-42d3-a456-426614174000";
    session = await focus.recover({ id: session.id, ownerId });
    for (let minute = 0; minute < 8; minute++) {
      now = new Date(now.getTime() + 60_000);
      session = await focus.checkpoint({ id: session.id, ownerId, revision: session.revision });
      const state = await shield.state(context);
      expect(state.session).toMatchObject({ id: session.id, status: "RUNNING" });
      expect(buildShieldRules(state, state.expiresAt, [], false, now.getTime())).toHaveLength(2);
    }
    expect(session.focusedSeconds).toBe(480);
    expect(await db.xpTransaction.count()).toBe(0);
  });
  it("reports connection only after a matching, recent extension receipt", async () => {
    const state = await shield.state(context);
    expect((await shield.status()).connection).toBe("Connection unconfirmed");
    const receipt = { version: state.version, sessionId: null, ruleCount: 0, overrideCount: 0, disabled: false };
    await shield.acknowledge(context, receipt); expect((await shield.status()).connection).toBe("Connected · extension reported");
    now = new Date(now.getTime() + 45_000); expect((await shield.status()).connection).toBe("Connection unconfirmed");
    await expect(shield.acknowledge(context, { ...receipt, ruleCount: 1 })).rejects.toThrow("Invalid protection");
    await expect(shield.acknowledge(context, { ...receipt, version: "b".repeat(64) })).rejects.toMatchObject({ status: 409 });
  });
  it("invalidates old receipts on website changes and denies forged fields", async () => {
    const state = await shield.state(context);
    const receipt = { version: state.version, sessionId: null, ruleCount: 0, overrideCount: 0, disabled: false };
    await shield.acknowledge(context, receipt);
    await shield.save({ enabled: true, presetIds: ["REDDIT"], customDomains: [] });
    expect((await shield.status()).connection).toBe("Connection unconfirmed");
    await expect(shield.acknowledge(context, receipt)).rejects.toMatchObject({ status: 409 });
    await expect(shield.acknowledge(context, { ...receipt, rules: [] })).rejects.toThrow();
  });
  it("requires same-origin loopback context for app setup, ignoring forwarded headers", () => {
    expect(sameOriginAppRequest(new Headers({ host: "localhost:3901", origin: "http://localhost:3901" }))).toBe("http://localhost:3901");
    const cases: Record<string, string>[] = [{ host: "localhost:3901", origin: "http://evil.com" }, { host: "evil.com", origin: "http://evil.com" }, { host: "127.0.0.1:3001" }, { host: "127.0.0.1:3001", origin: "http://127.0.0.1:3000", "x-forwarded-host": "127.0.0.1:3000" }];
    for (const input of cases) expect(() => sameOriginAppRequest(new Headers(input))).toThrow();
  });
  it("serves authenticated API requests without wildcard CORS or unnecessary mission data", async () => {
    const response = await handlers.GET(request());
    expect(response.status).toBe(200); expect(response.headers.get("access-control-allow-origin")).toBe(`chrome-extension://${id}`);
    expect(response.headers.get("cache-control")).toBe("no-store"); expect((await response.json()).session).toBeNull();
    const noOrigin = request(); noOrigin.headers.delete("Origin"); expect((await handlers.GET(noOrigin)).status).toBe(200);
  });
  it("authenticates the real loopback Host when Next synthesizes an internal request URL", async () => {
    const normal = request();
    const internal = new Request("http://internal-adapter/api/focus-shield", { headers: normal.headers });
    expect((await handlers.GET(internal)).status).toBe(200);
    internal.headers.set("Host", "attacker.example");
    expect((await handlers.GET(internal)).status).toBe(403);
  });
  it("denies missing/wrong API authentication, external origins and Host spoofing", async () => {
    const cases: Record<string, string>[] = [{ Authorization: "" }, { "X-Nexus-Extension": "b".repeat(32) }, { Origin: "http://evil.com" }, { Host: "evil.com" }];
    for (const headers of cases) {
      const response = await handlers.GET(request("GET", headers)); expect([401, 403]).toContain(response.status);
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    }
    expect((await handlers.POST(request("POST", { Authorization: "" }, { enabled: true }))).status).toBe(401);
  });
  it("limits preflight to the paired extension and a fixed method/header set", async () => {
    const valid = request("OPTIONS", { "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization,x-nexus-extension" });
    expect((await handlers.OPTIONS(valid)).status).toBe(204);
    const cases: Record<string, string>[] = [{ Origin: "http://evil.com" }, { "Access-Control-Request-Method": "DELETE" }, { "Access-Control-Request-Headers": "x-arbitrary" }];
    for (const headers of cases) expect((await handlers.OPTIONS(request("OPTIONS", { "Access-Control-Request-Method": "GET", ...headers }))).status).toBe(403);
  });
  it("accepts only bounded fixed-shape receipts, with no state-setting API", async () => {
    const state = await shield.state(context);
    const receipt = { version: state.version, sessionId: null, ruleCount: 0, overrideCount: 0, disabled: false };
    expect((await handlers.POST(request("POST", {}, receipt))).status).toBe(200);
    expect((await handlers.POST(request("POST", {}, { enabled: true, blockedDomains: ["reddit.com"] }))).status).toBe(400);
    expect((await handlers.POST(request("POST", {}, { ...receipt, notes: "x".repeat(5000) }))).status).toBe(400);
    expect((await shield.state(context)).enabled).toBe(false);
  });
});
