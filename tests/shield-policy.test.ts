import { describe, expect, it } from "vitest";
import { activeOverrides, buildShieldRules, localOrigin, matchesDomain, normalizeDomain, OVERRIDE_MS, shieldPreferencesSchema, shieldStateSchema, SHIELD_LEASE_MS, SHIELD_RULE_ID_BASE, validatedDomains, type ShieldState } from "@/features/shield/shield-policy";

const state: ShieldState = { protocol: 1, enabled: true, domains: ["youtube.com"], session: { id: "cm123456789012345678901234", status: "RUNNING", revision: 1 }, version: "a".repeat(64), issuedAt: 1000, expiresAt: 1000 + SHIELD_LEASE_MS };
describe("bounded host policy", () => {
  it.each([" YouTube.COM ", "https://youtube.com/", "youtube.com."])("normalizes %s", value => expect(normalizeDomain(value)).toBe("youtube.com"));
  it("preserves explicit subdomains instead of broadening them to the apex", () => expect(normalizeDomain("https://m.youtube.com/")).toBe("m.youtube.com"));
  it.each(["youtube.com", "www.youtube.com", "m.youtube.com", "deep.m.youtube.com"])("matches exact DNS boundaries for %s", host => expect(matchesDomain(host, "youtube.com")).toBe(true));
  it.each(["notyoutube.com", "youtube.com.evil.com", "youtube-com.com", "evilyoutube.com"])("does not suffix-match unrelated host %s", host => expect(matchesDomain(host, "youtube.com")).toBe(false));
  it.each(["", "com", "co.uk", "github.io", "*.youtube.com", "you*tube.com", "https://evil.com@youtube.com", "youtube.com/path", "https://youtube.com/watch?v=1", "https://youtube.com:8080/", "https://youtube.com/#a", "127.0.0.1", "192.168.1.1", "[::1]", "https://2130706433", "localhost", "nexus.localhost", "nexus.local", "nexus.lan", "example.invalid", "a..com", "-a.com", "a-.com", "a_foo.com", "a com", "https://youtube.com\\@evil.com", "éxample.com"])("rejects unsafe domain %s", value => expect(() => normalizeDomain(value)).toThrow());
  it("rejects duplicate normalized domains and overlap between presets/custom domains", () => {
    expect(() => validatedDomains(["YouTube.com", "youtube.com."])).toThrow("duplicated");
    expect(() => shieldPreferencesSchema.parse({ enabled: true, presetIds: ["YOUTUBE"], customDomains: ["m.youtube.com"] })).toThrow("covered");
    expect(() => validatedDomains(["m.youtube.com", "youtube.com"])).toThrow();
  });
  it("allows all presets to be optional and rejects arbitrary rule data", () => {
    expect(shieldPreferencesSchema.parse({ enabled: true, presetIds: [], customDomains: [] }).domains).toEqual([]);
    expect(() => shieldPreferencesSchema.parse({ enabled: true, presetIds: [], customDomains: [], rules: [{ action: "redirect" }] })).toThrow();
    expect(() => shieldStateSchema.parse({ ...state, rules: [] })).toThrow();
  });
  it("protects NEXUS origins on variable ports and rejects non-loopback origin forms", () => {
    expect(localOrigin("http://127.0.0.1:3001")).toBe("http://127.0.0.1:3001");
    expect(localOrigin("http://localhost:47891/")).toBe("http://localhost:47891");
    for (const value of ["https://localhost:3000", "http://127.0.0.1.evil.com:3000", "http://evil.com", "http://user@localhost:3000", "http://localhost:3000/focus"]) expect(() => localOrigin(value)).toThrow();
    for (const value of ["http://127.0.0.1:3001", "http://localhost:47891"]) expect(() => normalizeDomain(value)).toThrow();
  });
  it("generates fixed main-frame block rules, never arbitrary filters, scripts or redirects", () => {
    expect(buildShieldRules(state, state.expiresAt, [], false, 2000)).toEqual([{ id: SHIELD_RULE_ID_BASE + 1, priority: 1, action: { type: "block" }, condition: { requestDomains: ["youtube.com"], resourceTypes: ["main_frame"] } }]);
  });
  it.each(["PAUSED", "READY"] as const)("keeps %s sessions protected", status => expect(buildShieldRules({ ...state, session: { ...state.session!, status } }, state.expiresAt, [], false, 2000)).toHaveLength(1));
  it("removes rules at termination, expiry, preference disabling or local disable", () => {
    for (const rules of [buildShieldRules({ ...state, session: null }, state.expiresAt, [], false, 2000), buildShieldRules(state, state.expiresAt, [], false, state.expiresAt), buildShieldRules({ ...state, enabled: false }, state.expiresAt, [], false, 2000), buildShieldRules(state, state.expiresAt, [], true, 2000)]) expect(rules).toEqual([]);
  });
  it("bounds overrides by selected domain, session identity and five-minute expiry", () => {
    const override = { domain: "youtube.com", sessionId: state.session!.id, until: 2000 + OVERRIDE_MS };
    expect(buildShieldRules(state, 2000 + SHIELD_LEASE_MS, [override], false, 2000)).toEqual([]);
    expect(activeOverrides(state, [override], override.until)).toEqual([]);
    expect(activeOverrides(state, [{ ...override, sessionId: "another-session" }, { ...override, domain: "reddit.com" }], 2000)).toEqual([]);
  });
});
