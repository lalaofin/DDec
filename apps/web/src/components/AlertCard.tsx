"use client";
import { SEVERITY_LABELS, formatDateTime, type Alert, type AlertSource, type Zone } from "@ddec/shared";
import { StatusBadge } from "./StatusBadge";

export function AlertCard({
  alert,
  source,
  zones,
  following,
  onToggleFollow,
}: {
  alert: Alert;
  source?: AlertSource;
  zones: Zone[];
  following?: boolean;
  onToggleFollow?: () => void;
}) {
  const areaNames = alert.zoneIds.map((id) => zones.find((z) => z.id === id)?.name ?? "Unknown area").join(", ");
  const headingId = `alert-${alert.id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
  return (
    <article className={`card ${alert.isDemo ? "card-demo" : ""}`} aria-labelledby={headingId}>
      <StatusBadge status={alert.status} isDemo={alert.isDemo} />
      <h3 id={headingId}>{alert.title}</h3>
      <p>{alert.body}</p>
      <dl className="meta">
        <dt>Approximate area</dt>
        <dd>{areaNames}</dd>
        <dt>Level</dt>
        <dd>{SEVERITY_LABELS[alert.severity]}</dd>
        <dt>Source</dt>
        <dd>
          {source?.name ?? alert.sourceId}
          {source?.provenance && <span className="muted"> ({source.provenance})</span>}
        </dd>
        <dt>Published</dt>
        <dd>
          <time dateTime={alert.publishedAt}>{formatDateTime(alert.publishedAt)}</time>
        </dd>
        <dt>Last update</dt>
        <dd>
          <time dateTime={alert.updatedAt}>{formatDateTime(alert.updatedAt)}</time>
        </dd>
      </dl>
      {alert.status === "unconfirmed" && (
        <p className="notice">This information has not been confirmed. Do not treat it as fact.</p>
      )}
      {alert.officialGuidance && (
        <div className="guidance-inline">
          <h4>Official guidance</h4>
          <p>{alert.officialGuidance}</p>
        </div>
      )}
      {onToggleFollow && (
        <button type="button" onClick={onToggleFollow} aria-pressed={following}>
          {following ? "Stop following this alert" : "Follow updates to this alert"}
        </button>
      )}
    </article>
  );
}
