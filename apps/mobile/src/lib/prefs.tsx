import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_NOTIFICATION_PREFERENCES, type Language, type NotificationPreferences, type PublicUser, type Region, type RegionsResponse } from "@ddec/shared";
import { api, tokenStore, useApi } from "./api";

export interface Prefs {
  onboarded: boolean;
  regionId: string | null;
  language: Language;
  notifications: NotificationPreferences;
  acousticCueEnabled: boolean;
}
const DEFAULTS: Prefs = {
  onboarded: false,
  regionId: null,
  language: "en",
  notifications: DEFAULT_NOTIFICATION_PREFERENCES,
  acousticCueEnabled: false,
};
const KEY = "ddec:prefs:v1";

interface Ctx {
  prefs: Prefs;
  ready: boolean;
  update: (p: Partial<Prefs>) => void;
  user: PublicUser | null;
  setUser: (u: PublicUser | null) => void;
  signOut: () => Promise<void>;
}
const PrefsContext = createContext<Ctx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(null);

  useEffect(() => {
    (async () => {
      const raw = await AsyncStorage.getItem(KEY).catch(() => null);
      if (raw) setPrefs({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) });
      setReady(true);
      if (await tokenStore.get()) {
        api<{ user: PublicUser }>("/v1/me")
          .then((r) => setUser(r.user))
          .catch(() => setUser(null));
      }
    })();
  }, []);

  function update(p: Partial<Prefs>) {
    setPrefs((prev) => {
      const next = { ...prev, ...p };
      void AsyncStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
    if (user && (p.regionId !== undefined || p.language || p.notifications)) {
      void api("/v1/me/preferences", {
        method: "PATCH",
        body: JSON.stringify({ regionId: p.regionId, language: p.language, notifications: p.notifications }),
      }).catch(() => {});
    }
  }

  async function signOut() {
    await api("/v1/auth/logout", { method: "POST" }).catch(() => {});
    await tokenStore.clear();
    setUser(null);
  }

  return <PrefsContext.Provider value={{ prefs, ready, update, user, setUser, signOut }}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Ctx {
  const c = useContext(PrefsContext);
  if (!c) throw new Error("usePrefs outside provider");
  return c;
}

export function useRegions() {
  return useApi<RegionsResponse>("/v1/regions");
}

export function useCurrentRegion(): { region: Region | null; loading: boolean } {
  const { prefs } = usePrefs();
  const r = useRegions();
  return { region: r.data?.regions.find((x) => x.id === prefs.regionId) ?? null, loading: r.loading };
}
