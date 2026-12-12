import { describe, expect, it, afterEach } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { aggregateForMap, buildDemoAlerts, DEMO_REGIONS, DEMO_SOURCES, BUNDLED_GUIDANCE } from "@ddec/shared";
import { StatusBadge } from "@/components/StatusBadge";
import { AlertCard } from "@/components/AlertCard";
import { ZoneGrid } from "@/components/ZoneGrid";
import { GuidanceList } from "@/components/GuidanceList";
import { HealthNotice } from "@/components/States";

afterEach(cleanup);
const region = DEMO_REGIONS[0]!;

describe("status badges", () => {
  it("names each status in text, not only colour", () => {
    render(<StatusBadge status="unconfirmed" isDemo={false} />);
    expect(screen.getByText(/Unconfirmed – under review/)).toBeTruthy();
  });
  it("always adds a demo badge to fictional data", () => {
    render(<StatusBadge status="official" isDemo />);
    expect(screen.getByText(/Demonstration data \(fictional\)/)).toBeTruthy();
    expect(screen.getByText(/Official information/)).toBeTruthy();
  });
});

describe("alert card", () => {
  it("shows source, approximate area, publication and update times", () => {
    const alert = buildDemoAlerts()[0]!;
    render(<AlertCard alert={alert} source={DEMO_SOURCES[0]} zones={region.zones} />);
    const card = screen.getByRole("article");
    expect(within(card).getByText(/Approximate area/)).toBeTruthy();
    expect(within(card).getByText(/Old Mill, Central Northvale/)).toBeTruthy();
    expect(within(card).getByText(/fictional/i, { selector: "dd" })).toBeTruthy();
    expect(within(card).getByText("Published")).toBeTruthy();
    expect(within(card).getByText("Last update")).toBeTruthy();
    expect(within(card).getAllByText(/DEMO/).length).toBeGreaterThan(0);
  });
  it("warns that unconfirmed information is not fact", () => {
    const alert = buildDemoAlerts().find((a) => a.status === "unconfirmed")!;
    render(<AlertCard alert={alert} zones={region.zones} />);
    expect(screen.getByText(/has not been confirmed/)).toBeTruthy();
  });
});

describe("zone map", () => {
  const now = new Date();
  const agg = aggregateForMap(
    [{ zoneIds: [region.zones[4]!.id], status: "official", type: "official_information", at: now.toISOString(), isDemo: true }],
    region.zones.map((z) => z.id),
    { period: "7d", statuses: ["official", "confirmed", "under_review"], types: ["official_information", "incident", "report_summary"] },
    now,
  );
  it("provides every value in an accessible table", () => {
    render(<ZoneGrid zones={region.zones} aggregate={agg} isDemo />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(region.zones.length + 1);
    const row = within(table).getByRole("row", { name: /Central Northvale/ });
    expect(within(row).getAllByRole("cell")[0]!.textContent).toBe("1");
    expect(within(table).getByText(/DEMO – fictional data/)).toBeTruthy();
  });
  it("never renders a user position, points or movement", () => {
    const { container } = render(<ZoneGrid zones={region.zones} aggregate={agg} isDemo />);
    const text = container.textContent!.toLowerCase();
    for (const s of ["you are here", "your location", "trajectory", "heading", "speed", "latitude", "longitude"]) {
      expect(text).not.toContain(s);
    }
    expect(container.querySelector("svg circle, [data-user-location], img")).toBeNull();
  });
});

describe("guidance and data status", () => {
  it("shows the source, date and scope of guidance", () => {
    render(<GuidanceList items={BUNDLED_GUIDANCE.filter((g) => g.language === "en")} />);
    expect(screen.getAllByText(/pending review by a competent organisation/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Not dated by a source/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/not specific to your region/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Not yet validated/).length).toBeGreaterThan(0);
  });
  it("states clearly when data is stale or unavailable", () => {
    render(<HealthNotice health="stale" lastSuccessAt="2026-12-12T10:00:00.000Z" />);
    expect(screen.getByRole("status").textContent).toMatch(/May be out of date.*2026-12-12 10:00 UTC/);
    cleanup();
    render(<HealthNotice health="not_configured" />);
    expect(screen.getByRole("status").textContent).toMatch(/Live alerts unavailable/);
  });
});
