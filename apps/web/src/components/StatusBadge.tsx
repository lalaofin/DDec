import { STATUS_STYLES, statusToDisplayCategory, verificationLabel, type DisplayCategory, type VerificationStatus } from "@ddec/shared";

/** Status shown with a symbol, a text label and a pattern: never colour alone. */
export function CategoryBadge({ category }: { category: DisplayCategory }) {
  const s = STATUS_STYLES[category];
  return (
    <span className={`badge badge-${category}`} style={{ borderColor: s.color, color: s.color }}>
      <span aria-hidden="true">{s.symbol}</span> {s.label}
    </span>
  );
}

export function StatusBadge({ status, isDemo }: { status: VerificationStatus; isDemo: boolean }) {
  const cat = statusToDisplayCategory(status, false);
  return (
    <span className="badges">
      {isDemo && <CategoryBadge category="demo" />}
      {cat ? <CategoryBadge category={cat} /> : <span className="badge">{verificationLabel(status)}</span>}
    </span>
  );
}
