"use client";
import { SOURCE_HEALTH_LABELS, formatDateTime, type SourceHealth } from "@ddec/shared";
import type { ApiRequestError } from "@/lib/api";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p role="status" aria-live="polite" className="muted">
      {label}
    </p>
  );
}

export function ErrorState({ error, onRetry, fromCache }: { error: ApiRequestError; onRetry: () => void; fromCache?: boolean }) {
  return (
    <div role="alert" className="notice notice-error">
      <p>
        <strong>{fromCache ? "Showing saved information." : "Information unavailable."}</strong> {error.message}
        {fromCache && " What you see below may be out of date."}
      </p>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="notice">{children}</p>;
}

/** Explicit freshness status: up to date, stale, unavailable or not configured. */
export function HealthNotice({ health, lastSuccessAt }: { health: SourceHealth; lastSuccessAt?: string | null }) {
  const h = SOURCE_HEALTH_LABELS[health];
  const symbol = health === "ok" ? "✔" : health === "stale" ? "⏱" : "⚠";
  return (
    <div className={`notice notice-health notice-${health}`} role={health === "ok" ? undefined : "status"}>
      <strong>
        <span aria-hidden="true">{symbol}</span> Data status: {h.label}.
      </strong>{" "}
      {h.detail}
      {lastSuccessAt && <> Last update received: {formatDateTime(lastSuccessAt)}.</>}
    </div>
  );
}
