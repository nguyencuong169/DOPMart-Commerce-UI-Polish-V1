import { describe, expect, it } from "vitest";
import { dashboardRevenueDays } from "../src/utils/dashboardRevenue";

describe("Dashboard revenue chart", () => {
  it("groups around VN midnight, discards dates outside the chart and keeps true zero days", () => {
    expect(dashboardRevenueDays(["2026-12-18", "2026-12-19", "2026-12-20"], [
      { createdAt: "2026-12-18T16:59:59Z", total: 23000, netMerchandiseRevenue: 10000 },
      { createdAt: "2026-12-18T17:00:00Z", total: 50000, netMerchandiseRevenue: 21000 },
      { createdAt: "2026-12-20T17:00:00Z", total: 90000, netMerchandiseRevenue: 90000 },
    ])).toEqual([
      { key: "2026-12-18", total: 10000, count: 1 },
      { key: "2026-12-19", total: 21000, count: 1 },
      { key: "2026-12-20", total: 0, count: 0 },
    ]);
  });
  it("does not turn incomplete daily money into zero or show a partial total", () => {
    expect(dashboardRevenueDays(["2026-12-19"], [
      { createdAt: "2026-12-19T00:00:00Z", total: 13000, netMerchandiseRevenue: null },
      { createdAt: "2026-12-19T01:00:00Z", total: 50000, netMerchandiseRevenue: 21000 },
    ])).toEqual([{ key: "2026-12-19", total: null, count: 2 }]);
  });
});
