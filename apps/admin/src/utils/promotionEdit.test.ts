import { describe, expect, it } from "vitest";
import type { Promotion } from "../types/admin";
import { promotionChanges, promotionDateValue, vietnamDateTimeInput } from "./promotionEdit";

const original = "2026-12-19T17:00:35.988Z";

describe("voucher editor values", () => {
  it("renders Vietnam time and preserves the exact instant for an unchanged minute", () => {
    expect(vietnamDateTimeInput(original)).toBe("2026-12-20T00:00");
    expect(promotionDateValue("2026-12-20T00:00", original)).toBe(original);
  });

  it("serializes a changed Vietnam time, supports clearing, and rejects invalid dates", () => {
    expect(promotionDateValue("2026-12-20T10:15", original)).toBe("2026-12-20T03:15:00.000Z");
    expect(promotionDateValue("", original)).toBeNull();
    expect(() => promotionDateValue("2026-02-29T10:15", null)).toThrow();
  });

  it("sends just the changed terms, including explicit nulls and false values", () => {
    const current: Promotion = {
      id: "promo-1", code: "QA", kind: "percent", value: 12, minimum: 120000,
      quantityLimit: 40, active: true, startsAt: original, endsAt: null,
    };
    expect(promotionChanges(current, {...current, active: false, startsAt: null})).toEqual({active: false, startsAt: null});
    expect(promotionChanges(current, current)).toEqual({});
  });
});
