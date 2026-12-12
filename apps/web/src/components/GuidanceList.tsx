import { formatDateTime, type SafetyGuidance } from "@ddec/shared";
import { CategoryBadge } from "./StatusBadge";

export function GuidanceList({ items }: { items: SafetyGuidance[] }) {
  return (
    <>
      {items.map((g) => (
        <article key={g.id} className={`card ${g.isDemo ? "card-demo" : ""}`} aria-labelledby={`g-${g.id}`}>
          {g.isDemo && <CategoryBadge category="demo" />}
          <h3 id={`g-${g.id}`}>{g.title}</h3>
          <ol>
            {g.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <dl className="meta small">
            <dt>Source</dt>
            <dd>{g.sourceUrl ? <a href={g.sourceUrl} rel="noopener noreferrer">{g.sourceName}</a> : g.sourceName}</dd>
            <dt>Date</dt>
            <dd>{g.issuedAt ? formatDateTime(g.issuedAt) : "Not dated by a source"}</dd>
            <dt>Scope</dt>
            <dd>{g.regionId ? "Specific to this region" : "General guidance – not specific to your region"}</dd>
            <dt>Validation</dt>
            <dd>{g.validatedByCompetentOrg ? "Validated by a competent organisation" : "Not yet validated by a competent organisation"}</dd>
          </dl>
        </article>
      ))}
    </>
  );
}
