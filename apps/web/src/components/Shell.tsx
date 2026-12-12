"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { usePrefs } from "@/lib/prefs";
import { useCurrentRegion } from "@/lib/regions";
import { DemoBanner } from "./DemoBanner";

/** Sends first-time visitors to onboarding and shows the demo banner whenever demo data is selected. */
export function Shell({ children }: { children: React.ReactNode }) {
  const { prefs, ready } = usePrefs();
  const { region } = useCurrentRegion();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (ready && !prefs.onboarded && pathname !== "/onboarding" && pathname !== "/account") router.replace("/onboarding");
  }, [ready, prefs.onboarded, pathname, router]);

  return (
    <>
      <DemoBanner show={!!region?.isDemo} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
