import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PrefsProvider } from "@/lib/prefs";
import { Nav } from "@/components/Nav";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: "Civilian Safety Information",
  description: "Safety alerts and guidance from verified sources, and private observation reporting.",
  robots: { index: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PrefsProvider>
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          <header className="site">
            <p className="brand">Civilian Safety Information</p>
            <Nav />
          </header>
          <Shell>{children}</Shell>
        </PrefsProvider>
      </body>
    </html>
  );
}
