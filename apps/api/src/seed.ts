import { BUNDLED_GUIDANCE, DEMO_GUIDANCE, DEMO_REGIONS, buildDemoReports, type Region, type SafetyGuidance } from "@ddec/shared";
import type { Db } from "./db";

export async function upsertRegion(db: Db, region: Region) {
  await db.query(
    `INSERT INTO regions (id, name, country_code, is_demo) VALUES ($1,$2,$3,$4)
     ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, country_code=EXCLUDED.country_code, is_demo=EXCLUDED.is_demo, updated_at=now()`,
    [region.id, region.name, region.countryCode, region.isDemo],
  );
  for (const z of region.zones) {
    await db.query(
      `INSERT INTO zones (id, region_id, name, grid_col, grid_row, approx_lat, approx_lon) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, grid_col=EXCLUDED.grid_col, grid_row=EXCLUDED.grid_row,
         approx_lat=EXCLUDED.approx_lat, approx_lon=EXCLUDED.approx_lon, updated_at=now()`,
      [z.id, z.regionId, z.name, z.grid.col, z.grid.row, z.approxCentroid?.lat ?? null, z.approxCentroid?.lon ?? null],
    );
  }
}

export async function upsertGuidance(db: Db, g: SafetyGuidance) {
  await db.query(
    `INSERT INTO safety_guidance (id, region_id, language, title, steps, source_name, source_url, issued_at, validated_by_competent_org, is_demo)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, steps=EXCLUDED.steps, source_name=EXCLUDED.source_name,
       source_url=EXCLUDED.source_url, issued_at=EXCLUDED.issued_at, validated_by_competent_org=EXCLUDED.validated_by_competent_org, updated_at=now()`,
    [g.id, g.regionId, g.language, g.title, JSON.stringify(g.steps), g.sourceName, g.sourceUrl ?? null, g.issuedAt, g.validatedByCompetentOrg, g.isDemo],
  );
}

/** Seeds the fictional demo regions, guidance and example reports. Idempotent. */
export async function seedDemo(db: Db, now = new Date()) {
  for (const r of DEMO_REGIONS) await upsertRegion(db, r);
  for (const g of DEMO_GUIDANCE) await upsertGuidance(db, g);
  // Bundled general guidance is served from code; it is not stored, to avoid drift.
  void BUNDLED_GUIDANCE;
  await db.query("DELETE FROM observation_reports WHERE is_demo AND reporter_ref='demo-seed'");
  for (const r of buildDemoReports(now)) {
    await db.query(
      `INSERT INTO observation_reports (reporter_ref, region_id, zone_id, category, window_start, window_end, description, state, is_demo, decided_at, created_at)
       VALUES ('demo-seed',$1,$2,$3,$4,$5,$6,$7,true,$8,$9)`,
      [r.regionId, r.zoneId, r.category, r.windowStart, r.windowEnd, r.description ?? null, r.state, r.state === "under_review" ? null : r.receivedAt, r.receivedAt],
    );
  }
}
