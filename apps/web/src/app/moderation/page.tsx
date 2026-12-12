"use client";
import { useState } from "react";
import {
  OBSERVATION_CATEGORY_LABELS,
  formatDateTime,
  type ModerationQueueItem,
  type ModerationQueueResponse,
} from "@ddec/shared";
import { api, ApiRequestError, useApi } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { useRegions } from "@/lib/regions";
import { Empty, ErrorState, Loading } from "@/components/States";

function Item({ item, zoneName, onDone }: { item: ModerationQueueItem; zoneName: string; onDone: () => void }) {
  const [sourceRef, setSourceRef] = useState("");
  const [dupOf, setDupOf] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);

  async function decide(decision: "confirm" | "reject" | "mark_duplicate") {
    setError(null);
    try {
      await api(`/v1/moderation/reports/${item.id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, sourceReference: sourceRef || null, duplicateOfId: dupOf || null }),
      });
      onDone();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : "Failed.");
    }
  }

  return (
    <article className="card" aria-label={`Report ${item.id.slice(0, 8)}`}>
      <p>
        <strong>{OBSERVATION_CATEGORY_LABELS[item.category]}</strong> in {zoneName}
      </p>
      <p className="small">
        Window: {formatDateTime(item.windowStart)} – {formatDateTime(item.windowEnd)} · received {formatDateTime(item.receivedAt)} ·
        similar reports pending: {item.similarCount}
      </p>
      {item.description && <blockquote>{item.description}</blockquote>}
      {item.hasPhoto &&
        (showPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/v1/moderation/reports/${item.id}/photo`} alt="Photo attached to the report" style={{ maxWidth: "100%" }} />
        ) : (
          <button type="button" className="secondary" onClick={() => setShowPhoto(true)}>
            View photo (logged)
          </button>
        ))}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <label htmlFor={`src-${item.id}`}>
        Competent source reference (required to confirm)
        <span className="hint">E.g. the official bulletin or authority contact that confirmed this incident.</span>
      </label>
      <input id={`src-${item.id}`} value={sourceRef} onChange={(e) => setSourceRef(e.target.value)} />
      <label htmlFor={`dup-${item.id}`}>Original report id (to mark as duplicate)</label>
      <input id={`dup-${item.id}`} value={dupOf} onChange={(e) => setDupOf(e.target.value)} />
      <p style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
        <button type="button" onClick={() => decide("confirm")}>
          Confirm (with source)
        </button>
        <button type="button" className="secondary" onClick={() => decide("mark_duplicate")}>
          Mark duplicate
        </button>
        <button type="button" className="danger" onClick={() => decide("reject")}>
          Reject
        </button>
      </p>
      <p className="small muted">Report id: {item.id}</p>
    </article>
  );
}

export default function ModerationPage() {
  const { user } = usePrefs();
  const regions = useRegions();
  const q = useApi<ModerationQueueResponse>(user && (user.role === "moderator" || user.role === "admin") ? "/v1/moderation/queue" : null);
  const zoneName = (id: string) =>
    regions.data?.regions.flatMap((r) => r.zones).find((z) => z.id === id)?.name ?? id;

  if (!user || (user.role !== "moderator" && user.role !== "admin")) {
    return <Empty>This page is only available to moderators.</Empty>;
  }
  return (
    <>
      <h1>Moderation queue</h1>
      <p className="notice">
        Reporters are never identified to moderators. Only confirm a report when a competent source has confirmed the incident, and
        record that source. Rejected and duplicate reports are never published.
      </p>
      {q.loading && !q.data && <Loading />}
      {q.error && <ErrorState error={q.error} onRetry={q.reload} />}
      {q.data && q.data.items.length === 0 && <Empty>No reports are waiting for review.</Empty>}
      {q.data?.items.map((item) => <Item key={item.id} item={item} zoneName={zoneName(item.zoneId)} onDone={q.reload} />)}
    </>
  );
}
