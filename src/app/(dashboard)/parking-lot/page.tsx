import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Sprout } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ParkingForm } from "@/components/parking-lot/parking-form";
import { ParkingItemCard } from "@/components/parking-lot/parking-item";
import { PARKING_FILTERS, parkingFilterSchema } from "@/features/parking-lot/parking-schemas";
import { createParkingService, toParkingItem } from "@/features/parking-lot/parking-service";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Parking Lot" };

export default async function ParkingLotPage({ searchParams }: { searchParams: Promise<{ status?: string | string[] }> }) {
  await connection();
  const query = await searchParams;
  const parsed = parkingFilterSchema.safeParse(query.status ?? "UNREVIEWED");
  const filter = parsed.success ? parsed.data : "UNREVIEWED";
  const items = await createParkingService(prisma).list(filter);
  return <>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-5"><div><p className="mb-3 font-mono text-[10px] tracking-[0.17em] text-success">MAKE SPACE FOR THE CURRENT MISSION</p><h1 className="text-4xl font-semibold tracking-tight">Parking Lot<span className="text-primary">.</span></h1><p className="mt-3 text-sm leading-6 text-muted">Capture now. Decide during your weekly review.</p></div><ParkingForm /></div>
    <nav aria-label="Thought status" className="mb-6 flex flex-wrap gap-2">{Object.entries(PARKING_FILTERS).map(([value, label]) => <Link key={value} href={`/parking-lot?status=${value}`} aria-current={filter === value ? "page" : undefined} className={`mission-action ${filter === value ? "!border-primary/35 !bg-primary/10 !text-primary" : ""}`}>{label}</Link>)}</nav>
    {!parsed.success && <p role="alert" className="mb-5 text-sm text-primary">Choose a supported status. Showing unreviewed thoughts.</p>}
    <section aria-label={filter === "ALL" ? "All thoughts" : `${PARKING_FILTERS[filter]} thoughts`}><h2 className="mb-4 text-sm font-medium">{PARKING_FILTERS[filter]}</h2><div className="space-y-3">{items.map(item => <ParkingItemCard key={item.id} item={toParkingItem(item)} />)}</div>
      {!items.length && <Card className="flex min-h-64 flex-col items-center justify-center p-6 text-center"><Sprout size={26} className="mb-5 text-success" aria-hidden="true" /><h3 className="text-lg font-medium">No {filter === "ALL" ? "parked" : PARKING_FILTERS[filter].toLowerCase()} thoughts.</h3><p className="mt-3 max-w-sm text-sm leading-6 text-muted">Keep your attention on today. Capture a thought here when you need to set it aside.</p></Card>}
    </section>
    <p className="mt-7 text-xs leading-6 text-muted">A place for thoughts, without adding another task to your plan.</p>
  </>;
}
