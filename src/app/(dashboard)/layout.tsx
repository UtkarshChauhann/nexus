import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNavigation } from "@/components/layout/mobile-navigation";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <AppSidebar />
      <div className="min-w-0">
        <MobileNavigation />
        <AppHeader />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1320px] px-5 py-8 outline-none sm:px-9 sm:py-11 xl:px-14 xl:py-12">
          {children}
        </main>
      </div>
    </div>
  );
}
