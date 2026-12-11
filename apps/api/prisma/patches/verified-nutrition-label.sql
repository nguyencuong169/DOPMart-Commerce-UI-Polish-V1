-- Non-destructive upgrade for databases installed before verified labels.
-- Existing SKUs remain unverified; no data is inferred from old strings.
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "nutritionLabel" JSONB;
