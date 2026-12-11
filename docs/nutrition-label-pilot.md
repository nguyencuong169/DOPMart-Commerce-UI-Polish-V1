# Verified product labels (FR-01.2)

Admin → Sản phẩm → Chỉnh sửa SKU → Thông tin dinh dưỡng theo nhãn. Use the exact stocked variant, pack size and nutrition basis. Record a source reference and verification date; confirm “Công bố nhãn đã đối chiếu” and save. Enter values only if printed or supported by a verified manufacturer specification. Do not interpret an unlisted nutrient as zero or an absent allergy statement as “allergen-free”.

| Pick | Required evidence |
| --- | --- |
| One drink | Photo of the exact pack, ingredient/allergy statement and nutrition basis. Check whether caffeine is actually quantified. |
| One snack | Exact flavor, weight and serving basis; preserve trace/allergen wording. |
| One noodle cup | Cup, flavor and weight; note whether figures are dry/as prepared and the exact printed allergen wording. |

The customer ⓘ shows the confirmed date, basis, five SRS fields and a clear unknown state for unlisted fields. Evidence references remain private to authorized Admin access. Legacy blank/unsourced strings are not treated as verified. Combo detail directs customers to individual labels, not a fabricated total. CSV continues to update catalog fields, not evidence or label status; an API edit that omits the label preserves it. To withdraw a label, uncheck publication and confirm when saving.

Only disposable-test values are used in the automated fixture. No production SKU is populated automatically. See [database upgrade](database-workflow.md) before starting the API on an existing database.
