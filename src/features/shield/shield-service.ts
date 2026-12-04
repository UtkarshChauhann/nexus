import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { withWriteTransaction } from "@/lib/transactions";
import { DEFAULT_SHIELD, extensionIdSchema, localOrigin, shieldPreferencesSchema, shieldTokenSchema, SHIELD_LEASE_MS, type ShieldState } from "./shield-policy";

export class ShieldError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const configSchema = z.strictObject({ preferences: shieldPreferencesSchema, updatedAt: z.iso.datetime() });
const pairingSchema = z.strictObject({ extensionId: extensionIdSchema, origin: z.string().refine(value => { try { return localOrigin(value) === value; } catch { return false; } }), hash: z.string().regex(/^[a-f0-9]{64}$/), createdAt: z.iso.datetime() });
export const receiptInputSchema = z.strictObject({
  version: z.string().regex(/^[a-f0-9]{64}$/), sessionId: z.string().nullable(),
  ruleCount: z.number().int().min(0).max(50), overrideCount: z.number().int().min(0).max(50), disabled: z.boolean(),
});
const receiptSchema = receiptInputSchema.extend({ reportedAt: z.number().int() });
export type ShieldContext = { origin: string; extensionId: string; token: string; browserOrigin: string | null };
export function sameOriginAppRequest(headers: Pick<Headers, "get">): string {
  try {
    const origin = localOrigin(headers.get("origin") ?? "");
    if (origin !== localOrigin(`http://${headers.get("host") ?? ""}`)) throw new Error();
    return origin;
  } catch { throw new ShieldError("Focus Shield setup must be opened from the same local NEXUS origin.", 403); }
}

export function createShieldService(db: PrismaClient, clock: () => Date = () => new Date()) {
  function preferences(value: unknown) {
    return configSchema.parse(value ?? { preferences: DEFAULT_SHIELD, updatedAt: "1970-01-01T00:00:00.000Z" });
  }
  function authorized(pairing: unknown, context: ShieldContext) {
    const stored = pairingSchema.safeParse(pairing);
    if (!stored.success || !shieldTokenSchema.safeParse(context.token).success || !extensionIdSchema.safeParse(context.extensionId).success) throw new ShieldError("Extension is not authorized. Pair again in NEXUS.", 401);
    const data = stored.data;
    if (context.origin !== data.origin || context.extensionId !== data.extensionId || (context.browserOrigin !== null && context.browserOrigin !== `chrome-extension://${data.extensionId}`) || !timingSafeEqual(Buffer.from(hash(context.token), "hex"), Buffer.from(data.hash, "hex"))) throw new ShieldError("Extension is not authorized. Pair again in NEXUS.", 401);
    return data;
  }
  async function snapshot(tx: Prisma.TransactionClient, config: ReturnType<typeof preferences>): Promise<ShieldState> {
    const open = await tx.focusSession.findUnique({ where: { openSlot: 1 }, select: { id: true, status: true, revision: true } });
    const session = open && ["RUNNING", "PAUSED", "READY"].includes(open.status) ? { ...open, status: open.status as "RUNNING" | "PAUSED" | "READY" } : null;
    const { enabled, domains } = config.preferences;
    const issuedAt = clock().getTime();
    return { protocol: 1, enabled, domains, session, issuedAt, expiresAt: issuedAt + SHIELD_LEASE_MS,
      version: hash(JSON.stringify({ enabled, domains, sessionId: session?.id ?? null })) };
  }
  return {
    async status() {
      return db.$transaction(async tx => {
        const settings = await tx.appSettings.findUnique({ where: { id: 1 } });
        let config: ReturnType<typeof preferences>;
        let invalidConfiguration = false;
        try { config = preferences(settings?.focusShield); }
        catch { config = preferences(null); invalidConfiguration = true; }
        const state = await snapshot(tx, config);
        const pairing = pairingSchema.safeParse(settings?.shieldPairing);
        const receipt = receiptSchema.safeParse(settings?.shieldReceipt);
        const recent = receipt.success && clock().getTime() >= receipt.data.reportedAt && clock().getTime() - receipt.data.reportedAt < 45_000 && receipt.data.version === state.version;
        const connected = pairing.success && recent;
        const report = connected && receipt.success ? receipt.data : null;
        return { preferences: { enabled: config.preferences.enabled, presetIds: config.preferences.presetIds, customDomains: config.preferences.customDomains },
          paired: pairing.success, extensionId: pairing.success ? pairing.data.extensionId : null,
          pairedOrigin: pairing.success ? pairing.data.origin : null,
          connection: !pairing.success ? "Not paired" : connected ? "Connected · extension reported" : "Connection unconfirmed",
          protection: invalidConfiguration ? "Invalid Shield configuration · save valid preferences to repair" : !state.enabled ? "Disabled in NEXUS" : !pairing.success ? "Extension not paired" : !connected ? "Protection unconfirmed" : report?.disabled ? "Disabled in extension" : !state.session ? "Ready · no open session" : report?.overrideCount ? "Temporary override active" : report?.ruleCount ? "Active · last confirmed" : "No websites blocked",
          active: !!(connected && state.session && state.enabled && report && !report.disabled && report.ruleCount > 0),
          reportedAt: report?.reportedAt ?? null, updatedAt: config.updatedAt };
      });
    },
    async save(input: unknown) {
      const parsed = shieldPreferencesSchema.parse(input);
      const savedPreferences = { enabled: parsed.enabled, presetIds: parsed.presetIds, customDomains: parsed.customDomains };
      return withWriteTransaction(db, async tx => {
        const stored = await tx.appSettings.findUnique({ where: { id: 1 } });
        let before: ReturnType<typeof preferences> | null = null;
        try { before = stored?.focusShield ? configSchema.parse(stored.focusShield) : null; } catch { /* Explicit valid save can replace malformed Shield settings without touching activity. */ }
        if (before && JSON.stringify(before.preferences) === JSON.stringify(parsed)) return;
        const focusShield = { preferences: savedPreferences, updatedAt: clock().toISOString() };
        await tx.appSettings.upsert({ where: { id: 1 }, create: { focusShield }, update: { focusShield, shieldReceipt: Prisma.DbNull } });
      });
    },
    async pair(input: unknown, appOrigin: string) {
      const extensionId = extensionIdSchema.parse(input);
      const origin = localOrigin(appOrigin);
      const secret = randomBytes(32).toString("base64url");
      await withWriteTransaction(db, tx => tx.appSettings.upsert({ where: { id: 1 },
        create: { shieldPairing: { extensionId, origin, hash: hash(secret), createdAt: clock().toISOString() } },
        update: { shieldPairing: { extensionId, origin, hash: hash(secret), createdAt: clock().toISOString() }, shieldReceipt: Prisma.DbNull } }));
      return { secret, origin };
    },
    async revoke() {
      await withWriteTransaction(db, tx => tx.appSettings.update({ where: { id: 1 }, data: { shieldPairing: Prisma.DbNull, shieldReceipt: Prisma.DbNull } }));
    },
    async state(context: ShieldContext) {
      return db.$transaction(async tx => {
        const settings = await tx.appSettings.findUnique({ where: { id: 1 } });
        authorized(settings?.shieldPairing, context);
        return snapshot(tx, preferences(settings?.focusShield));
      });
    },
    async acknowledge(context: ShieldContext, input: unknown) {
      const data = receiptInputSchema.parse(input);
      return withWriteTransaction(db, async tx => {
        const settings = await tx.appSettings.findUnique({ where: { id: 1 } });
        authorized(settings?.shieldPairing, context);
        const state = await snapshot(tx, preferences(settings?.focusShield));
        if (data.version !== state.version || data.sessionId !== (state.session?.id ?? null)) throw new ShieldError("State changed. Synchronize again.", 409);
        if (data.ruleCount + data.overrideCount > state.domains.length || ((!state.enabled || !state.session || data.disabled) && data.ruleCount > 0)) throw new ShieldError("Invalid protection receipt.");
        if (state.enabled && state.session && !data.disabled && data.ruleCount + data.overrideCount !== state.domains.length) throw new ShieldError("Incomplete protection receipt.");
        await tx.appSettings.update({ where: { id: 1 }, data: { shieldReceipt: { ...data, reportedAt: clock().getTime() } } });
      });
    },
    async preflight(origin: string, browserOrigin: string | null) {
      const settings = await db.appSettings.findUnique({ where: { id: 1 }, select: { shieldPairing: true } });
      const pairing = pairingSchema.safeParse(settings?.shieldPairing);
      return pairing.success && pairing.data.origin === origin && browserOrigin === `chrome-extension://${pairing.data.extensionId}`;
    },
  };
}
export type ShieldStatus = Awaited<ReturnType<ReturnType<typeof createShieldService>["status"]>>;
