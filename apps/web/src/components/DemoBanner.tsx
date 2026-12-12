"use client";
import { t } from "@ddec/shared";
import { usePrefs } from "@/lib/prefs";

export function DemoBanner({ show }: { show: boolean }) {
  const { prefs } = usePrefs();
  if (!show) return null;
  return (
    <div className="demo-banner" role="note">
      <span aria-hidden="true">◇ </span>
      {t(prefs.language, "demo.banner")}
    </div>
  );
}
