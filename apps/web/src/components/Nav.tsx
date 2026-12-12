"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type MessageKey } from "@ddec/shared";
import { usePrefs } from "@/lib/prefs";

const ITEMS: { href: string; key: MessageKey }[] = [
  { href: "/", key: "nav.home" },
  { href: "/map", key: "nav.map" },
  { href: "/report", key: "nav.report" },
  { href: "/guidance", key: "nav.guidance" },
  { href: "/history", key: "nav.stats" },
  { href: "/settings", key: "nav.settings" },
];

export function Nav() {
  const pathname = usePathname();
  const { prefs, user } = usePrefs();
  return (
    <nav aria-label="Main">
      <ul className="nav">
        {ITEMS.map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={pathname === i.href ? "page" : undefined}>
              {t(prefs.language, i.key)}
            </Link>
          </li>
        ))}
        {(user?.role === "moderator" || user?.role === "admin") && (
          <li>
            <Link href="/moderation" aria-current={pathname === "/moderation" ? "page" : undefined}>
              Moderation
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
