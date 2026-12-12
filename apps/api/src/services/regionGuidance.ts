import type { Language, Region, SafetyGuidance } from "@ddec/shared";
import { bundledGuidanceFor } from "@ddec/shared";
import type { Db } from "../db";

/** Region and guidance management. */
export class RegionGuidanceService {
  constructor(
    private db: Db,
    private demoModeEnabled: boolean,
  ) {}

  async listRegions(): Promise<Region[]> {
    const regions = await this.db.query<{
      id: string;
      name: string;
      country_code: string;
      is_demo: boolean;
      created_at: Date;
      updated_at: Date;
    }>("SELECT * FROM regions WHERE ($1 OR NOT is_demo) ORDER BY is_demo, name", [this.demoModeEnabled]);
    const zones = await this.db.query<{
      id: string;
      region_id: string;
      name: string;
      grid_col: number;
      grid_row: number;
      approx_lat: string | null;
      approx_lon: string | null;
    }>("SELECT * FROM zones ORDER BY grid_row, grid_col");
    return regions.rows.map((r) => ({
      id: r.id,
      name: r.name,
      countryCode: r.country_code,
      isDemo: r.is_demo,
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
      zones: zones.rows
        .filter((z) => z.region_id === r.id)
        .map((z) => ({
          id: z.id,
          regionId: z.region_id,
          name: z.name,
          grid: { col: z.grid_col, row: z.grid_row },
          approxCentroid:
            z.approx_lat !== null && z.approx_lon !== null ? { lat: Number(z.approx_lat), lon: Number(z.approx_lon) } : undefined,
        })),
    }));
  }

  async getRegion(regionId: string): Promise<Region | null> {
    return (await this.listRegions()).find((r) => r.id === regionId) ?? null;
  }

  /**
   * Region-specific guidance first (if any), then general guidance. When no
   * region-specific guidance exists, the response says so.
   */
  async guidance(regionId: string | undefined, language: Language) {
    const res = await this.db.query<{
      id: string;
      region_id: string | null;
      language: Language;
      title: string;
      steps: string[];
      source_name: string;
      source_url: string | null;
      issued_at: Date | null;
      validated_by_competent_org: boolean;
      is_demo: boolean;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT g.* FROM safety_guidance g LEFT JOIN regions r ON r.id = g.region_id
       WHERE g.region_id = $1 AND ($2 OR NOT g.is_demo)
       ORDER BY g.language = $3 DESC, g.updated_at DESC`,
      [regionId ?? null, this.demoModeEnabled],
    );
    const regional: SafetyGuidance[] = res.rows.map((g) => ({
      id: g.id,
      regionId: g.region_id,
      language: g.language,
      title: g.title,
      steps: g.steps,
      sourceName: g.source_name,
      sourceUrl: g.source_url ?? undefined,
      issuedAt: g.issued_at?.toISOString() ?? null,
      validatedByCompetentOrg: g.validated_by_competent_org,
      isDemo: g.is_demo,
      createdAt: g.created_at.toISOString(),
      updatedAt: g.updated_at.toISOString(),
    }));
    return {
      guidance: [...regional, ...bundledGuidanceFor(language)],
      regionSpecificAvailable: regional.some((g) => !g.isDemo),
    };
  }
}
