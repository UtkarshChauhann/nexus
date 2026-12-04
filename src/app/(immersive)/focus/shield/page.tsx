import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { FocusShell } from "@/components/focus/focus-shell";
import { ShieldConfiguration } from "@/components/shield/shield-configuration";
import { createShieldService } from "@/features/shield/shield-service";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Focus Shield" };
export default async function ShieldPage() {
  await connection();
  return <FocusShell back={<Link href="/focus" className="mission-action">Return to Focus</Link>}><section className="mx-auto w-full max-w-xl"><h1 className="text-3xl font-medium">Focus Shield<span className="text-primary">.</span></h1><p className="mt-3 text-sm leading-6 text-muted">Choose your boundaries. Keep your next step clear.</p><ShieldConfiguration initial={await createShieldService(prisma).status()} /></section></FocusShell>;
}
