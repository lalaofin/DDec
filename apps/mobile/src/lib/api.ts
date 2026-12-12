import { useCallback, useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import type { ApiError } from "@ddec/shared";

/** Public, non-secret base URL of the API. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";
const TOKEN_KEY = "ddec.session";

/**
 * Session tokens live only in the platform keystore (Keychain / Android Keystore).
 * The Expo web preview has no keystore, so it keeps the token in memory only
 * (lost on reload). The production web app is apps/web, which uses an httpOnly cookie.
 */
let memoryToken: string | null = null;
export const tokenStore =
  Platform.OS === "web"
    ? {
        get: async () => memoryToken,
        set: async (t: string) => void (memoryToken = t),
        clear: async () => void (memoryToken = null),
      }
    : {
        get: () => SecureStore.getItemAsync(TOKEN_KEY),
        set: (t: string) => SecureStore.setItemAsync(TOKEN_KEY, t, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
        clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
      };

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { rawBody?: boolean } = {}): Promise<T> {
  const token = await tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...(typeof init.body === "string" ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init.headers as Record<string, string>),
      },
    });
  } catch {
    throw new ApiRequestError(0, "offline", "The service could not be reached. Check your connection.");
  }
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!res.ok) {
    if (res.status === 401) await tokenStore.clear();
    const e = json?.error;
    throw new ApiRequestError(res.status, e?.code ?? "error", e?.message ?? "Something went wrong. Please try again.", e?.fields);
  }
  return json as T;
}

export interface Resource<T> {
  data: T | null;
  error: ApiRequestError | null;
  loading: boolean;
  fromCache: boolean;
  reload: () => void;
}

/** Fetch with an on-device cache of the last good response for offline display. */
export function useApi<T>(path: string | null): Resource<T> {
  const [state, setState] = useState<Omit<Resource<T>, "reload">>({ data: null, error: null, loading: !!path, fromCache: false });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    api<T>(path)
      .then(async (data) => {
        if (cancelled) return;
        setState({ data, error: null, loading: false, fromCache: false });
        await AsyncStorage.setItem(`cache:${path}`, JSON.stringify(data)).catch(() => {});
      })
      .catch(async (error: ApiRequestError) => {
        const raw = await AsyncStorage.getItem(`cache:${path}`).catch(() => null);
        if (cancelled) return;
        const cached = raw ? (JSON.parse(raw) as T) : null;
        setState({ data: cached, error, loading: false, fromCache: cached !== null });
      });
    return () => {
      cancelled = true;
    };
  }, [path, nonce]);
  return { ...state, reload };
}
