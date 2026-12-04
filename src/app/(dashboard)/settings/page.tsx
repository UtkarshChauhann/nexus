import type { Metadata } from "next";
import { connection } from "next/server";
import packageInfo from "../../../../package.json";
import { SettingsForms } from "@/components/settings/settings-forms";
import { Card } from "@/components/ui/card";
import { createSettingsService } from "@/features/settings/settings-service";
import { STUDY_TIMEZONE } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Settings" };
export default async function SettingsPage() {
  await connection();
  const settings = await createSettingsService(prisma).get();
  return <div className="mx-auto max-w-3xl"><header className="mb-8"><h1 className="text-4xl font-semibold tracking-tight">Settings<span className="text-primary">.</span></h1><p className="mt-3 text-sm leading-6 text-muted">Keep your defaults practical. Save each section independently.</p></header>
    <SettingsForms initial={settings} />
    <Card className="mt-6 p-5 sm:p-6"><h2 className="text-lg font-medium">General</h2><dl className="mt-5 space-y-4 text-sm"><div><dt className="text-muted">Study timezone (read-only)</dt><dd className="mt-1 font-mono">{STUDY_TIMEZONE}</dd></div><div><dt className="text-muted">Application version</dt><dd className="mt-1 font-mono">{packageInfo.version} · V1</dd></div><div><dt className="text-muted">Storage</dt><dd className="mt-1 leading-6">Local SQLite on this computer. No cloud sync. Back up regularly with <code className="text-primary">npm run db:backup</code>; see README for safe restore instructions.</dd></div></dl>
      <p className="mt-5 text-xs leading-6 text-muted">Focus Shield is optional and its Chrome website blocking remains unreliable. Focus Mode works independently.</p>
    </Card>
  </div>;
}
