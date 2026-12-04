import "../shared/csp";
import { z } from "zod";
import { activeOverrides, buildShieldRules, localOrigin, normalizeDomain, OVERRIDE_MS, shieldStateSchema, shieldTokenSchema, SHIELD_LEASE_MS, SHIELD_RULE_ID_BASE } from "../../src/features/shield/shield-policy";

type Rule = ReturnType<typeof buildShieldRules>[number];
const ruleSchema = z.strictObject({ id: z.number().int(), priority: z.literal(1), action: z.strictObject({ type: z.literal("block") }),
  condition: z.strictObject({ requestDomains: z.tuple([z.string()]), resourceTypes: z.tuple([z.literal("main_frame")]) }) });
const connectionSchema = z.strictObject({ origin: z.string().transform(localOrigin), token: shieldTokenSchema });
const overrideSchema = z.strictObject({ domain: z.string(), until: z.number().int().nonnegative(), sessionId: z.string() });
const storageSchema = z.strictObject({
  connection: connectionSchema.nullable(),
  cache: z.strictObject({ state: shieldStateSchema, leaseUntil: z.number().int(), lastSuccess: z.number().int() }).nullable(),
  overrides: z.array(overrideSchema).max(50), disabled: z.boolean(), connectionLost: z.boolean(), error: z.string(),
});
type Stored = z.infer<typeof storageSchema>;
const empty = (): Stored => ({ connection: null, cache: null, overrides: [], disabled: false, connectionLost: false, error: "" });
export interface ShieldBrowser {
  extensionId: string;
  load(): Promise<unknown>;
  store(value: Stored): Promise<void>;
  rules(): Promise<unknown[]>;
  updateRules(removeRuleIds: number[], addRules: Rule[]): Promise<void>;
  schedule(expiry: number | null): Promise<void>;
  badge(text: string): Promise<void>;
  diagnostic?(level: "info" | "error", event: string, details: Record<string, unknown>): void;
}

export function shieldErrorMessage(error: unknown) {
  // Never serialize request objects, headers, stored pairing data or arbitrary errors.
  return (error instanceof Error ? error.message : "Unknown Chrome/connection error")
    .replace(/[A-Za-z0-9_-]{43,}/g, "[redacted]").slice(0, 300);
}
class RuleInstallationError extends Error {}
type Command = { type: "status" | "sync" | "disconnect" | "disable" | "enable" } | { type: "connect"; origin: string; token: string } | { type: "override"; domain: string };
const messageSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.enum(["status", "sync", "disconnect", "disable", "enable"]) }),
  z.strictObject({ type: z.literal("connect"), origin: z.string().max(100), token: shieldTokenSchema }),
  z.strictObject({ type: z.literal("override"), domain: z.string().max(253) }),
]);
class HttpError extends Error { constructor(readonly status: number) { super("Local sync failed."); } }

export function createShieldController(browser: ShieldBrowser, request: typeof fetch = fetch, clock: () => number = Date.now) {
  let queue: Promise<unknown> = Promise.resolve();
  const diagnostic = (level: "info" | "error", event: string, details: Record<string, unknown>) => browser.diagnostic?.(level, event, details);
  function managedRules(rules: unknown[], data: Stored) {
    return rules.filter(rule => {
      const id = z.object({ id: z.number().int() }).parse(rule).id;
      if (id > SHIELD_RULE_ID_BASE && id <= SHIELD_RULE_ID_BASE + 50) return true;
      // Upgrade only recognizable v1 rules for known configured domains, not
      // arbitrary low-numbered rules owned by another extension subsystem.
      const legacy = ruleSchema.safeParse(rule);
      return id >= 1 && id <= 50 && legacy.success && !!data.cache?.state.domains.includes(legacy.data.condition.requestDomains[0]);
    });
  }
  function sameRules(current: unknown[], desired: Rule[]) {
    const canonical = z.array(ruleSchema).safeParse(current);
    return canonical.success && JSON.stringify(canonical.data.sort((a, b) => a.id - b.id)) === JSON.stringify(desired);
  }
  async function load(): Promise<Stored> {
    try { return storageSchema.parse((await browser.load()) ?? empty()); }
    catch { return { ...empty(), error: "Saved configuration is invalid. Pair again." }; }
  }
  async function apply(data: Stored) {
    const now = clock();
    // A rollback of the machine clock must never renew a cached lease.
    const valid = data.cache && now >= data.cache.lastSuccess && data.cache.leaseUntil <= data.cache.lastSuccess + SHIELD_LEASE_MS;
    const cache = valid ? data.cache : null;
    data.overrides = activeOverrides(cache?.state ?? null, data.overrides, now);
    const desired = buildShieldRules(cache?.state ?? null, cache?.leaseUntil ?? 0, data.overrides, data.disabled, now);
    try {
      const current = managedRules(await browser.rules(), data);
      if (!sameRules(current, desired)) {
        const ids = current.map(rule => z.object({ id: z.number().int() }).parse(rule).id);
        diagnostic("info", "Installing blocking rules", { generatedRuleCount: desired.length, removedRuleCount: ids.length });
        await browser.updateRules(ids, desired);
      }
      // An accepted Promise is not a read-back. Never acknowledge intended rules
      // as installed unless Chrome returns the same managed rules afterwards.
      const confirmed = managedRules(await browser.rules(), data);
      if (!sameRules(confirmed, desired)) throw new Error("Chrome rule read-back differs from the requested blocking rules.");
      diagnostic("info", "Blocking rules confirmed by getDynamicRules", { installedRuleCount: confirmed.length });
    } catch (error) {
      const message = shieldErrorMessage(error);
      diagnostic("error", "Chrome blocking rule installation failed", { message });
      throw new RuleInstallationError(message);
    }
    const deadlines = [cache && cache.leaseUntil > now ? cache.leaseUntil : null, ...data.overrides.map(item => item.until)].filter((value): value is number => value !== null);
    await browser.schedule(deadlines.length ? Math.min(...deadlines) : null);
    await browser.badge(data.connectionLost ? "?" : desired.length ? "ON" : data.overrides.length ? "5m" : "");
    await browser.store(data);
    return desired;
  }
  async function http(connection: NonNullable<Stored["connection"]>, method: "GET" | "POST", body?: unknown) {
    const response = await request(`${connection.origin}/api/focus-shield`, {
      method, credentials: "omit", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { Authorization: `Bearer ${connection.token}`, "X-Nexus-Extension": browser.extensionId, ...(method === "POST" ? { "Content-Type": "application/json" } : {}) },
      ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      diagnostic("error", "Local API request rejected", { method, status: response.status });
      throw new HttpError(response.status);
    }
    return response;
  }
  function receipt(data: Stored, rules: Rule[]) {
    return { version: data.cache!.state.version, sessionId: data.cache!.state.session?.id ?? null,
      ruleCount: rules.length, overrideCount: data.overrides.length, disabled: data.disabled };
  }
  async function synchronize(data: Stored) {
    // Enforce expiry before any network operation, including startup and browser restart.
    await apply(data);
    if (!data.connection) return;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await http(data.connection, "GET");
        const state = shieldStateSchema.parse(await response.json());
        diagnostic("info", "Authoritative NEXUS state received", { paired: true, enabled: state.enabled, sessionOpen: !!state.session,
          sessionStatus: state.session?.status ?? null, selectedDomains: state.domains });
        const now = clock();
        if (Math.abs(state.issuedAt - now) > 30_000 || state.expiresAt <= now) throw new Error("Invalid state clock.");
        data.cache = { state, lastSuccess: now, leaseUntil: Math.min(state.expiresAt, now + SHIELD_LEASE_MS) };
        data.overrides = activeOverrides(state, data.overrides, now);
        data.connectionLost = false; data.error = "";
        const rules = await apply(data); // Only acknowledge after Chrome accepted the rules.
        await http(data.connection, "POST", receipt(data, rules));
        return;
      } catch (error) {
        if (error instanceof RuleInstallationError) throw error;
        diagnostic("error", "Synchronization failed", { message: shieldErrorMessage(error), ...(error instanceof HttpError ? { status: error.status } : {}) });
        if (error instanceof HttpError && error.status === 409 && attempt === 0) continue;
        if (error instanceof HttpError && [401, 403].includes(error.status)) {
          data.connection = null; data.cache = null; data.overrides = []; data.error = "Pairing was revoked or is invalid. Pair again.";
        } else { data.connectionLost = true; data.error = "Connection lost or synchronization unconfirmed. Cached protection expires with its lease."; }
        await apply(data);
        return;
      }
    }
  }
  function view(data: Stored, rules: Rule[]) {
    const now = clock();
    return { origin: data.connection?.origin ?? "", paired: !!data.connection, disabled: data.disabled,
      connection: !data.connection ? "Not paired" : data.connectionLost ? "Connection lost" : "Connected",
      protection: rules.length ? data.connectionLost ? "Cached protection · not synchronized" : "Focus Shield active" : data.disabled ? "Disabled in extension" : data.overrides.length ? "Temporary override active" : data.cache && data.cache.leaseUntil <= now ? "Lease expired · websites allowed" : "No websites blocked",
      domains: data.cache?.state.domains ?? [], sessionOpen: !!data.cache?.state.session,
      installedRuleCount: rules.length,
      leaseUntil: data.cache?.leaseUntil ?? null, overrides: data.overrides.map(item => ({ domain: item.domain, until: item.until })), error: data.error };
  }
  async function execute(input: unknown) {
    const command: Command = messageSchema.parse(input);
    const data = await load();
    diagnostic("info", "Connection status", { paired: !!data.connection, disabled: data.disabled, command: command.type });
    if (command.type === "connect") {
      data.connection = connectionSchema.parse({ origin: command.origin, token: command.token });
      data.cache = null; data.overrides = []; data.disabled = false; data.connectionLost = true; data.error = "";
      await browser.store(data);
    }
    if (command.type === "disconnect") {
      const connection = data.connection;
      data.connection = null; data.disabled = true; data.overrides = []; data.connectionLost = false; data.error = "";
      const rules = await apply(data); // Remove protection and credentials before best-effort reporting.
      if (connection && data.cache) { try { await http(connection, "POST", receipt(data, rules)); } catch { /* Local disconnect remains effective even when the server is unavailable. */ } }
      data.cache = null; await browser.store(data); return view(data, rules);
    }
    if (command.type === "disable") data.disabled = true;
    if (command.type === "enable") data.disabled = false;
    if (command.type === "override") {
      const domain = normalizeDomain(command.domain);
      if (!data.connection || data.disabled || !data.cache?.state.enabled || !data.cache.state.session || data.cache.leaseUntil <= clock() || !data.cache.state.domains.includes(domain)) throw new Error("Choose a configured domain during an open, protected session.");
      data.overrides = [...data.overrides.filter(item => item.domain !== domain), { domain, until: clock() + OVERRIDE_MS, sessionId: data.cache.state.session.id }];
    }
    // Popup status requests also reconcile. No page messages/content scripts are accepted.
    await synchronize(data);
    return view(data, await apply(data));
  }
  return {
    dispatch(input: unknown) {
      const task = queue.then(() => execute(input));
      queue = task.catch(() => undefined); // Keep the queue usable; the caller still receives failures.
      return task;
    },
  };
}
export type ShieldPopupStatus = Awaited<ReturnType<ReturnType<typeof createShieldController>["dispatch"]>>;
