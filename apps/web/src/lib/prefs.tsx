"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_NOTIFICATION_PREFERENCES, type Language, type NotificationPreferences, type PublicUser } from "@ddec/shared";
import { api } from "./api";

/**
 * Preferences kept on the device. Nothing here is sent anywhere unless the
 * user signs in, in which case region, language and notification choices are
 * synced to their account.
 */
export interface Prefs {
  onboarded: boolean;
  regionId: string | null;
  language: Language;
  notifications: NotificationPreferences;
  acousticCueEnabled: boolean;
}

const DEFAULT_PREFS: Prefs = {
  onboarded: false,
  regionId: null,
  language: "en",
  notifications: DEFAULT_NOTIFICATION_PREFERENCES,
  acousticCueEnabled: false,
};

interface Ctx {
  prefs: Prefs;
  ready: boolean;
  update: (p: Partial<Prefs>) => void;
  user: PublicUser | null;
  setUser: (u: PublicUser | null) => void;
  refreshUser: () => Promise<void>;
}

const PrefsContext = createContext<Ctx | null>(null);
const KEY = "ddec:prefs:v1";

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setPrefs({ ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<Prefs>) });
    } catch {}
    setReady(true);
    void refreshUser();
  }, []);

  useEffect(() => {
    if (ready) document.documentElement.lang = prefs.language;
  }, [prefs.language, ready]);

  async function refreshUser() {
    try {
      const me = await api<{ user: PublicUser; notifications: NotificationPreferences }>("/v1/me");
      setUser(me.user);
    } catch {
      setUser(null);
    }
  }

  function update(p: Partial<Prefs>) {
    setPrefs((prev) => {
      const next = { ...prev, ...p };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    if (user && (p.regionId !== undefined || p.language || p.notifications)) {
      void api("/v1/me/preferences", {
        method: "PATCH",
        body: JSON.stringify({ regionId: p.regionId, language: p.language, notifications: p.notifications }),
      }).catch(() => {});
    }
  }

  return <PrefsContext.Provider value={{ prefs, ready, update, user, setUser, refreshUser }}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Ctx {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside PrefsProvider");
  return ctx;
}
