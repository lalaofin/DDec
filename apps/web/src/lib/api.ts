"use client";
import { useCallback, useEffect, useState } from "react";
import type { ApiError } from "@ddec/shared";

/** All requests go through the same-origin /api proxy; the session cookie is httpOnly. */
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

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      credentials: "same-origin",
      headers: { ...(init.body && typeof init.body === "string" ? { "content-type": "application/json" } : {}), ...init.headers },
    });
  } catch {
    throw new ApiRequestError(0, "offline", "The service could not be reached. Check your connection.");
  }
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!res.ok) {
    const e = json?.error;
    throw new ApiRequestError(res.status, e?.code ?? "error", e?.message ?? "Something went wrong. Please try again.", e?.fields);
  }
  return json as T;
}

export interface Resource<T> {
  data: T | null;
  error: ApiRequestError | null;
  loading: boolean;
  /** True when `data` comes from the device cache because the latest request failed. */
  fromCache: boolean;
  reload: () => void;
}

/** Fetches a resource and keeps the last good copy on the device for offline display. */
export function useApi<T>(path: string | null): Resource<T> {
  const [state, setState] = useState<Omit<Resource<T>, "reload">>({ data: null, error: null, loading: !!path, fromCache: false });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    api<T>(path)
      .then((data) => {
        if (cancelled) return;
        try {
          localStorage.setItem(`cache:${path}`, JSON.stringify(data));
        } catch {}
        setState({ data, error: null, loading: false, fromCache: false });
      })
      .catch((error: ApiRequestError) => {
        if (cancelled) return;
        let cached: T | null = null;
        try {
          const raw = localStorage.getItem(`cache:${path}`);
          cached = raw ? (JSON.parse(raw) as T) : null;
        } catch {}
        setState({ data: cached, error, loading: false, fromCache: cached !== null });
      });
    return () => {
      cancelled = true;
    };
  }, [path, nonce]);

  return { ...state, reload };
}
