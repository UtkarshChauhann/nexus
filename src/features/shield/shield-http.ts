import "server-only";
import { z } from "zod";
import { localOrigin } from "./shield-policy";
import { ShieldError, type createShieldService, type ShieldContext } from "./shield-service";

type Service = ReturnType<typeof createShieldService>;
export function createShieldHandlers(service: Service) {
  function origin(request: Request) {
    try {
      // Next can synthesize an internal request.url authority. Validate the actual
      // HTTP Host instead; only literal loopback hosts are allowed, and auth binds
      // this canonical origin/port to the pairing. Forwarded headers are ignored.
      return localOrigin(`http://${request.headers.get("host") ?? ""}`);
    } catch { throw new ShieldError("Local origin required.", 403); }
  }
  function context(request: Request): ShieldContext {
    return { origin: origin(request), token: /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "",
      extensionId: request.headers.get("x-nexus-extension") ?? "", browserOrigin: request.headers.get("origin") };
  }
  function headers(request: Request) {
    const result = new Headers({ "Cache-Control": "no-store", "Vary": "Origin", "X-Content-Type-Options": "nosniff" });
    const browserOrigin = request.headers.get("origin");
    if (browserOrigin && /^chrome-extension:\/\/[a-p]{32}$/.test(browserOrigin)) result.set("Access-Control-Allow-Origin", browserOrigin);
    return result;
  }
  function failure(error: unknown) {
    const status = error instanceof ShieldError ? error.status : error instanceof z.ZodError ? 400 : 503;
    // Never return connection strings, pairing credentials, database errors or request bodies.
    return Response.json({ error: status === 503 ? "NEXUS state is temporarily unavailable." : status === 409 ? "State changed. Synchronize again." : "Request not authorized or invalid." }, { status, headers: { "Cache-Control": "no-store", "Vary": "Origin" } });
  }
  return {
    async GET(request: Request) {
      try { const state = await service.state(context(request)); return Response.json(state, { headers: headers(request) }); }
      catch (error) { return failure(error); }
    },
    async POST(request: Request) {
      try {
        const auth = context(request);
        await service.state(auth); // Authenticate before reading a body.
        if (request.headers.get("content-type") !== "application/json" || Number(request.headers.get("content-length") ?? 0) > 4096) throw new ShieldError("Invalid receipt.");
        const body = await request.text();
        if (body.length > 4096) throw new ShieldError("Invalid receipt.");
        let input: unknown;
        try { input = JSON.parse(body); } catch { throw new ShieldError("Invalid receipt."); }
        await service.acknowledge(auth, input);
        return Response.json({ ok: true }, { headers: headers(request) });
      } catch (error) { return failure(error); }
    },
    async OPTIONS(request: Request) {
      try {
        if (!(await service.preflight(origin(request), request.headers.get("origin"))) || !["GET", "POST"].includes(request.headers.get("access-control-request-method") ?? "")) throw new ShieldError("Origin not approved.", 403);
        const requested = (request.headers.get("access-control-request-headers") ?? "").toLowerCase().split(",").map(value => value.trim()).filter(Boolean);
        if (requested.some(value => !["authorization", "content-type", "x-nexus-extension"].includes(value))) throw new ShieldError("Headers not approved.", 403);
        const responseHeaders = headers(request);
        responseHeaders.set("Access-Control-Allow-Methods", "GET, POST");
        responseHeaders.set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Nexus-Extension");
        return new Response(null, { status: 204, headers: responseHeaders });
      } catch (error) { return failure(error); }
    },
  };
}
