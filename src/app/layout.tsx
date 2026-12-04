import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "NEXUS — Personal Mission Control", template: "%s · NEXUS" },
  description: "A focused, local-first command center for placement preparation. One clear day at a time.",
};

export const viewport: Viewport = { themeColor: "#0B0C11" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="skip-link">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
