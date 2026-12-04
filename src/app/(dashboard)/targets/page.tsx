import type { Metadata } from "next";
import { connection } from "next/server";
import { Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { TargetForm } from "@/components/targets/target-form";
import { StarterTemplateControl, TargetCard } from "@/components/targets/target-card";
import { createTargetService, toTargetItem } from "@/features/targets/target-service";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Placement Targets" };
export default async function TargetsPage() {
  await connection();
  const targets = await createTargetService(prisma).list();
  return <>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-5"><div><p className="mb-3 font-mono text-[10px] tracking-[0.17em] text-primary">ONE TARGET IN FOCUS</p><h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-[38px]">Placement Targets<span className="text-primary">.</span></h1><p className="mt-3 text-sm leading-6 text-muted">Prepare for the next assessment. Keep your direction clear.</p></div><TargetForm /></div>
    <div className="space-y-6">{targets.length ? targets.map(target => <TargetCard key={target.id} target={toTargetItem(target)} />) : <Card className="flex min-h-64 flex-col items-center justify-center px-5 py-9 text-center"><Target size={28} strokeWidth={1.4} className="mb-5 text-primary" aria-hidden="true" /><h2 className="text-xl font-medium">No placement targets yet.</h2><p className="mt-3 max-w-md text-sm leading-6 text-muted">Add a company and role, then shape its assessment stages around your own preparation.</p></Card>}<StarterTemplateControl /></div>
  </>;
}
