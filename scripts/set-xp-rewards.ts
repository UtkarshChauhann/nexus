import "dotenv/config";
import { readFile } from "node:fs/promises";
import { prisma } from "../src/lib/prisma";
import { createProgressionService } from "../src/features/progression/xp-service";

try {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: npm run xp:rewards -- path/to/rewards.json");
  const input: unknown = JSON.parse(await readFile(path, "utf8"));
  await createProgressionService(prisma).updateRewards(input);
  console.log("Validated mission reward configuration saved. Existing awards are unchanged.");
} finally { await prisma.$disconnect(); }
