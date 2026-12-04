import { prisma } from "@/lib/prisma";
import { createShieldService } from "@/features/shield/shield-service";
import { createShieldHandlers } from "@/features/shield/shield-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handlers = createShieldHandlers(createShieldService(prisma));
export const GET = handlers.GET;
export const POST = handlers.POST;
export const OPTIONS = handlers.OPTIONS;
