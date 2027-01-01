-- All SQL source files are UTF-8; require UTF-8 client/server communication.
SET client_encoding TO 'UTF8';

-- DOPMart PostgreSQL schema baseline
-- Source of truth for a fresh database. PostgreSQL 16+.
-- db:setup replaces public only on a recognized disposable local DOP Mart demo.

-- Prisma DateTime columns are UTC timestamps without a zone. Make their NOW()
-- defaults agree for Prisma, psql and pg clients, including future connections.
SET LOCAL TIME ZONE 'UTC';
DO $timezone$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC');
END
$timezone$;

CREATE TABLE "Category" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "icon" TEXT NOT NULL DEFAULT '',
  "sortOrder" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE "PartnerStore" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "tagline" TEXT NOT NULL DEFAULT '',
  "description" TEXT NOT NULL DEFAULT '',
  "ownerName" TEXT NOT NULL DEFAULT '',
  "contactInfo" TEXT NOT NULL DEFAULT '',
  "themeTone" TEXT NOT NULL DEFAULT 'orange' CHECK ("themeTone" IN ('orange','navy','green','purple','community')),
  "status" TEXT NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE','PAUSED','ARCHIVED','PENDING')),
  "dailyHours" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PartnerStore_status_sortOrder_idx" ON "PartnerStore"("status", "sortOrder");

CREATE TABLE "Product" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "brand" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "shelfLife" TEXT NOT NULL,
  "calories" TEXT NOT NULL,
  "sugar" TEXT NOT NULL,
  "sodium" TEXT NOT NULL,
  "protein" TEXT NOT NULL,
  "category" TEXT NOT NULL REFERENCES "Category"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "badge" TEXT NOT NULL,
  "desc" TEXT NOT NULL,
  "price" INTEGER NOT NULL CHECK ("price" >= 0),
  "costPrice" INTEGER NOT NULL DEFAULT 0 CHECK ("costPrice" >= 0),
  "costKnown" BOOLEAN NOT NULL DEFAULT false,
  "target" INTEGER NOT NULL DEFAULT 10 CHECK ("target" > 0),
  "imagePath" TEXT,
  "oldPrice" INTEGER CHECK ("oldPrice" IS NULL OR "oldPrice" >= 0),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "variantGroup" TEXT,
  "variantLabel" TEXT,
  "baseUnit" TEXT,
  "partnerStoreId" TEXT REFERENCES "PartnerStore"("id") ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE INDEX "Product_partnerStoreId_active_idx" ON "Product"("partnerStoreId", "active");

CREATE TABLE "ProductUnit" (
  CONSTRAINT "ProductUnit_price_nonnegative" CHECK ("price" >= 0),
  CONSTRAINT "ProductUnit_multiplier_positive" CHECK ("multiplier" > 0),
  "id" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "multiplier" INTEGER NOT NULL DEFAULT 1,
  "price" INTEGER NOT NULL,
  "oldPrice" INTEGER,
  "imagePath" TEXT,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Inventory" (
  "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "quantity" INTEGER NOT NULL DEFAULT 0 CHECK ("quantity" >= 0),
  "reservedQuantity" INTEGER NOT NULL DEFAULT 0 CHECK ("reservedQuantity" >= 0 AND "reservedQuantity" <= "quantity"),
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "Customer" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "phone" TEXT,
  "passwordHash" TEXT
);

CREATE TABLE "Staff" (
  "id" TEXT PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "passwordHash" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE "Order" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "checkoutKey" TEXT,
  "sourceChannel" TEXT,
  "address" TEXT NOT NULL DEFAULT '',
  "phone" TEXT NOT NULL DEFAULT '',
  "recipient" TEXT NOT NULL DEFAULT '',
  "payment" TEXT NOT NULL DEFAULT 'cod',
  "subtotal" INTEGER NOT NULL DEFAULT 0 CHECK ("subtotal" >= 0),
  "shippingFee" INTEGER NOT NULL DEFAULT 0 CHECK ("shippingFee" >= 0),
  "discount" INTEGER NOT NULL DEFAULT 0 CHECK ("discount" >= 0),
  "promotionCode" TEXT,
  "promotionKind" TEXT,
  "promotionValue" INTEGER CHECK ("promotionValue" IS NULL OR "promotionValue" >= 0),
  "promotionDailyAccountGroup" TEXT,
  "merchandiseDiscount" INTEGER NOT NULL DEFAULT 0 CHECK ("merchandiseDiscount" >= 0),
  "shippingDiscount" INTEGER NOT NULL DEFAULT 0 CHECK ("shippingDiscount" >= 0),
  "total" INTEGER NOT NULL CHECK ("total" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "Order_customerId_checkoutKey_key" UNIQUE ("customerId", "checkoutKey")
);

CREATE TABLE "OrderItem" (
  "id" TEXT PRIMARY KEY,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "productNameAtSale" TEXT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unitPrice" INTEGER NOT NULL CHECK ("unitPrice" >= 0),
  "unitCostAtSale" INTEGER CHECK ("unitCostAtSale" IS NULL OR "unitCostAtSale" >= 0),
  "sourceComboId" TEXT,
  "unitName" TEXT,
  "unitMultiplier" INTEGER NOT NULL DEFAULT 1,
  "unitId" TEXT REFERENCES "ProductUnit"("id") ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE "Promotion" (
  "id" TEXT PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "kind" TEXT NOT NULL,
  "value" INTEGER NOT NULL CHECK ("value" >= 0),
  "minimum" INTEGER NOT NULL DEFAULT 0 CHECK ("minimum" >= 0),
  "quantityLimit" INTEGER NOT NULL DEFAULT 0
    CONSTRAINT "Promotion_quantityLimit_nonnegative" CHECK ("quantityLimit" >= 0),
  "accountLimit" INTEGER NOT NULL DEFAULT 1 CONSTRAINT "Promotion_accountLimit_nonnegative" CHECK ("accountLimit" >= 0),
  "active" BOOLEAN NOT NULL DEFAULT false,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "dailyAccountGroup" TEXT,
  CONSTRAINT "Promotion_daily_account_group_check" CHECK ("dailyAccountGroup" IS NULL OR
    ("dailyAccountGroup" ~ '^[a-z0-9-]{1,80}$' AND (NOT active OR
      ("quantityLimit" > 0 AND kind IN ('fixed','percent') AND "startsAt" IS NOT NULL AND "endsAt" IS NOT NULL
       AND "endsAt" = "startsAt" + interval '3 days' AND ("startsAt" + interval '7 hours')::time = time '00:00:00'))))
);

CREATE TABLE "SavedVoucher" (
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "promotionCode" TEXT NOT NULL REFERENCES "Promotion"("code") ON UPDATE CASCADE ON DELETE CASCADE,
  "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("customerId", "promotionCode")
);
CREATE INDEX "SavedVoucher_promotionCode_idx" ON "SavedVoucher"("promotionCode");

CREATE TABLE "Combo" (
  "id" TEXT PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "desc" TEXT,
  "status" TEXT NOT NULL DEFAULT 'active',
  "quantityLimit" INTEGER NOT NULL DEFAULT 0 CHECK ("quantityLimit" >= 0),
  "quantitySold" INTEGER NOT NULL DEFAULT 0 CHECK ("quantitySold" >= 0),
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "dailyHours" TEXT,
  "comboPrice" INTEGER NOT NULL CHECK ("comboPrice" > 0),
  "discountPct" INTEGER NOT NULL DEFAULT 0 CHECK ("discountPct" BETWEEN 0 AND 100),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Combo_date_range_check" CHECK ("startDate" IS NULL OR "endDate" IS NULL OR "startDate" <= "endDate")
);

CREATE TABLE "ComboItem" (
  "id" TEXT PRIMARY KEY,
  "comboId" TEXT NOT NULL REFERENCES "Combo"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "qty" INTEGER NOT NULL DEFAULT 1 CHECK ("qty" > 0),
  "discountPct" INTEGER CHECK ("discountPct" IS NULL OR "discountPct" BETWEEN 0 AND 100),
  CONSTRAINT "ComboItem_comboId_productId_key" UNIQUE ("comboId", "productId")
);

CREATE TABLE "StaffSession" (
  "id" TEXT PRIMARY KEY,
  "staffId" TEXT NOT NULL REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "refreshHash" TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3)
);

CREATE TABLE "AuditLog" (
  "id" TEXT PRIMARY KEY,
  "staffId" TEXT REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "action" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "StockReceipt" (
  "id" TEXT PRIMARY KEY,
  "reference" TEXT NOT NULL UNIQUE,
  "supplierName" TEXT NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdBy" TEXT NOT NULL REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "confirmedAt" TIMESTAMP(3)
);

CREATE TABLE "StockReceiptItem" (
  "id" TEXT PRIMARY KEY,
  "receiptId" TEXT NOT NULL REFERENCES "StockReceipt"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unitCost" INTEGER NOT NULL CHECK ("unitCost" >= 0),
  "multiplier" INTEGER NOT NULL DEFAULT 1,
  "unitName" TEXT,
  CONSTRAINT "StockReceiptItem_receiptId_productId_key" UNIQUE ("receiptId", "productId")
);

-- BEGIN ORDER_COST_ADJUSTMENT_DDL
CREATE TABLE "OrderCostAdjustment" (
  "id" TEXT PRIMARY KEY,
  "receiptItemId" TEXT NOT NULL REFERENCES "StockReceiptItem"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "orderItemId" TEXT NOT NULL REFERENCES "OrderItem"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "auditId" TEXT NOT NULL REFERENCES "AuditLog"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "previousCost" BIGINT NOT NULL CHECK ("previousCost" >= 0),
  "correctedCost" BIGINT NOT NULL CHECK ("correctedCost" >= 0),
  "amount" BIGINT NOT NULL CHECK ("amount" <> 0 AND "amount" = "correctedCost" - "previousCost"),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderCostAdjustment_auditId_orderItemId_key" UNIQUE ("auditId", "orderItemId")
);
CREATE INDEX "OrderCostAdjustment_orderItemId_idx" ON "OrderCostAdjustment" ("orderItemId");
CREATE INDEX "OrderCostAdjustment_receiptItemId_idx" ON "OrderCostAdjustment" ("receiptItemId");
-- END ORDER_COST_ADJUSTMENT_DDL

CREATE TABLE "StockMovement" (
  "id" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "delta" INTEGER NOT NULL CHECK ("delta" <> 0),
  "reason" TEXT NOT NULL,
  "staffId" TEXT REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "receiptId" TEXT REFERENCES "StockReceipt"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "CustomerSession" (
  "hash" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "expiresAt" TIMESTAMP(3) NOT NULL
);

-- BEGIN CUSTOMER_AUTH_DDL
CREATE TABLE "CustomerPasskey" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "rpId" TEXT NOT NULL,
  "publicKey" BYTEA NOT NULL,
  "counter" BIGINT NOT NULL DEFAULT 0 CHECK ("counter" BETWEEN 0 AND 4294967295),
  "transports" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "label" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3)
);
CREATE INDEX "CustomerPasskey_customerId_idx" ON "CustomerPasskey"("customerId");

CREATE TABLE "CustomerAuthChallenge" (
  "id" TEXT PRIMARY KEY,
  "purpose" TEXT NOT NULL CHECK ("purpose" IN ('passkey-register','passkey-login')),
  "challenge" TEXT NOT NULL,
  "customerId" TEXT REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "sessionHash" TEXT,
  "context" JSONB,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "CustomerAuthChallenge_expiresAt_idx" ON "CustomerAuthChallenge"("expiresAt");
CREATE INDEX "CustomerAuthChallenge_customerId_idx" ON "CustomerAuthChallenge"("customerId");

-- END CUSTOMER_AUTH_DDL

CREATE TABLE "CartItem" (
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unitId" TEXT NOT NULL DEFAULT '',
  PRIMARY KEY ("customerId", "productId", "unitId")
);

-- BEGIN CART_REBUY_DDL
CREATE TABLE "CartRebuy" (
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "requestId" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("customerId", "requestId")
);
-- END CART_REBUY_DDL

CREATE TABLE "CustomerAddress" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "recipient" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "address" TEXT NOT NULL
);

CREATE TABLE "WishlistItem" (
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  PRIMARY KEY ("customerId", "productId")
);


CREATE TABLE "OrderCombo" (
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "comboId" TEXT NOT NULL REFERENCES "Combo"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "name" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unitPrice" INTEGER NOT NULL CHECK ("unitPrice" >= 0),
  PRIMARY KEY ("orderId", "comboId")
);

CREATE TABLE "GroupOrder" (
  "id" TEXT PRIMARY KEY,
  "inviteCode" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "ownerCartSnapshot" JSONB,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  "orderId" TEXT UNIQUE REFERENCES "Order"("id") ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE "GroupOrderMember" (
  "id" TEXT PRIMARY KEY,
  "groupId" TEXT NOT NULL REFERENCES "GroupOrder"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readyAt" TIMESTAMP(3),
  CONSTRAINT "GroupOrderMember_groupId_customerId_key" UNIQUE ("groupId", "customerId"),
  CONSTRAINT "GroupOrderMember_groupId_id_key" UNIQUE ("groupId", "id")
);

CREATE TABLE "GroupOrderItem" (
  "id" TEXT PRIMARY KEY,
  "groupId" TEXT NOT NULL REFERENCES "GroupOrder"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "memberId" TEXT NOT NULL,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "unitId" TEXT NOT NULL DEFAULT '',
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  CONSTRAINT "GroupOrderItem_groupId_memberId_fkey" FOREIGN KEY ("groupId", "memberId")
    REFERENCES "GroupOrderMember"("groupId", "id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "GroupOrderItem_memberId_productId_unitId_key" UNIQUE ("memberId", "productId", "unitId")
);

CREATE INDEX "Product_category_active_idx" ON "Product"("category", "active");
CREATE INDEX "Product_imagePath_idx" ON "Product"("imagePath");
CREATE INDEX "Product_variantGroup_idx" ON "Product"("variantGroup");
CREATE UNIQUE INDEX "ProductUnit_productId_name_key" ON "ProductUnit"("productId", "name");
CREATE INDEX "ProductUnit_productId_sortOrder_idx" ON "ProductUnit"("productId", "sortOrder");
CREATE INDEX "Order_customerId_createdAt_idx" ON "Order"("customerId", "createdAt");
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");
CREATE INDEX "Order_status_completedAt_idx" ON "Order"("status", "completedAt");
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");
CREATE INDEX "Order_promotionCode_status_idx" ON "Order"("promotionCode", "status");
CREATE INDEX "Order_daily_account_usage_idx" ON "Order"("customerId", "promotionDailyAccountGroup", "createdAt");
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");
CREATE INDEX "Combo_isActive_status_idx" ON "Combo"("isActive", "status");
CREATE INDEX "StaffSession_staffId_idx" ON "StaffSession"("staffId");
CREATE INDEX "AuditLog_staffId_createdAt_idx" ON "AuditLog"("staffId", "createdAt");
CREATE INDEX "StockReceipt_status_createdAt_idx" ON "StockReceipt"("status", "createdAt");
CREATE INDEX "StockReceipt_createdBy_idx" ON "StockReceipt"("createdBy");
CREATE INDEX "StockReceiptItem_productId_idx" ON "StockReceiptItem"("productId");
CREATE INDEX "StockMovement_productId_createdAt_idx" ON "StockMovement"("productId", "createdAt");
CREATE INDEX "StockMovement_receiptId_idx" ON "StockMovement"("receiptId");
CREATE INDEX "StockMovement_staffId_createdAt_idx" ON "StockMovement"("staffId", "createdAt");
CREATE INDEX "CustomerSession_expiresAt_idx" ON "CustomerSession"("expiresAt");
CREATE INDEX "CustomerSession_customerId_idx" ON "CustomerSession"("customerId");
CREATE INDEX "CustomerAddress_customerId_idx" ON "CustomerAddress"("customerId");
CREATE INDEX "OrderCombo_comboId_idx" ON "OrderCombo"("comboId");
CREATE INDEX "GroupOrder_ownerId_createdAt_idx" ON "GroupOrder"("ownerId", "createdAt");
CREATE INDEX "GroupOrder_status_expiresAt_idx" ON "GroupOrder"("status", "expiresAt");
CREATE INDEX "GroupOrderMember_customerId_joinedAt_idx" ON "GroupOrderMember"("customerId", "joinedAt");
CREATE INDEX "GroupOrderItem_groupId_productId_idx" ON "GroupOrderItem"("groupId", "productId");

CREATE TABLE "AnnouncementCampaign" (
  "id" TEXT PRIMARY KEY,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('news','promotions')),
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1 CHECK ("revision" >= 1),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdById" TEXT REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "publishedAt" TIMESTAMP(3),
  "publishedById" TEXT REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "recipientCount" INTEGER,
  CHECK (("publishedAt" IS NULL AND "recipientCount" IS NULL) OR
         ("publishedAt" IS NOT NULL AND "recipientCount" IS NOT NULL AND "recipientCount" > 0))
);
CREATE INDEX "AnnouncementCampaign_updatedAt_id_idx" ON "AnnouncementCampaign"("updatedAt","id");

CREATE TABLE "CustomerNotification" (
  "id" TEXT PRIMARY KEY,
  "campaignId" TEXT REFERENCES "AnnouncementCampaign"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "kind" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "href" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3)
);

CREATE TABLE "StaffNotification" (
  "id" TEXT PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "href" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "StaffNotificationRead" (
  "notificationId" TEXT NOT NULL REFERENCES "StaffNotification"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "staffId" TEXT NOT NULL REFERENCES "Staff"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("notificationId", "staffId")
);

CREATE INDEX "CustomerNotification_customerId_createdAt_id_idx" ON "CustomerNotification"("customerId","createdAt","id");
CREATE INDEX "CustomerNotification_customerId_readAt_idx" ON "CustomerNotification"("customerId","readAt");
CREATE INDEX "StaffNotification_createdAt_id_idx" ON "StaffNotification"("createdAt","id");
CREATE INDEX "StaffNotificationRead_staffId_idx" ON "StaffNotificationRead"("staffId");

CREATE TABLE "CustomerNotificationPreference" (
  "customerId" TEXT PRIMARY KEY REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "news" BOOLEAN NOT NULL DEFAULT false,
  "promotions" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE UNIQUE INDEX "CustomerNotification_customerId_campaignId_key" ON "CustomerNotification"("customerId","campaignId");
CREATE INDEX "CustomerNotification_campaignId_idx" ON "CustomerNotification"("campaignId");

-- Additive office board storage; never seed live listings from browser samples.
CREATE TABLE "ClassifiedPost" (
  "id" TEXT PRIMARY KEY,
  "ownerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestId" TEXT NOT NULL CHECK (length("requestId") BETWEEN 24 AND 64),
  "type" TEXT NOT NULL CHECK ("type" IN ('Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống')),
  "title" TEXT NOT NULL CHECK (length(btrim("title")) BETWEEN 1 AND 70),
  "body" TEXT NOT NULL CHECK (length(btrim("body")) BETWEEN 1 AND 500),
  "contact" TEXT NOT NULL CHECK (length(btrim("contact")) BETWEEN 1 AND 85),
  -- Category-specific line: price (Cần bán, Cần mua, Trao đổi) or place/time (Tặng đồ, Tìm đồ thất lạc, Âm nhạc, Ăn uống).
  "detail" TEXT CHECK ("detail" IS NULL OR length(btrim("detail")) BETWEEN 1 AND 80),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "endedAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  CHECK ("expiresAt" > "createdAt")
);
CREATE UNIQUE INDEX "ClassifiedPost_ownerId_requestId_key" ON "ClassifiedPost"("ownerId", "requestId");
CREATE INDEX "ClassifiedPost_ownerId_createdAt_idx" ON "ClassifiedPost"("ownerId", "createdAt");
CREATE INDEX "ClassifiedPost_deletedAt_endedAt_expiresAt_idx" ON "ClassifiedPost"("deletedAt", "endedAt", "expiresAt");

CREATE TABLE "ClassifiedReport" (
  "postId" TEXT NOT NULL REFERENCES "ClassifiedPost"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reporterId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reason" TEXT NOT NULL CHECK ("reason" IN ('Thông tin không chính xác', 'Tin trùng lặp', 'Nội dung không phù hợp')),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hiddenAt" TIMESTAMP(3),
  PRIMARY KEY ("postId", "reporterId")
);
CREATE INDEX "ClassifiedReport_reporterId_hiddenAt_idx" ON "ClassifiedReport"("reporterId", "hiddenAt");
CREATE INDEX "ClassifiedReport_createdAt_idx" ON "ClassifiedReport"("createdAt");

-- Social layer of the office board: one reaction (heart, haha, wow, sad) per customer per post, short comments (soft-deleted).
CREATE TABLE "ClassifiedLike" (
  "postId" TEXT NOT NULL REFERENCES "ClassifiedPost"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reaction" TEXT NOT NULL DEFAULT 'heart' CHECK ("reaction" IN ('heart','haha','wow','sad')),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("postId", "customerId")
);
CREATE INDEX "ClassifiedLike_customerId_createdAt_idx" ON "ClassifiedLike"("customerId", "createdAt");

CREATE TABLE "ClassifiedComment" (
  "id" TEXT PRIMARY KEY,
  "postId" TEXT NOT NULL REFERENCES "ClassifiedPost"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "authorId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "body" TEXT NOT NULL CHECK (length(btrim("body")) BETWEEN 1 AND 300),
  -- One level of replies: a reply points at a top-level comment of the same post.
  "parentId" TEXT REFERENCES "ClassifiedComment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3)
);
CREATE INDEX "ClassifiedComment_postId_deletedAt_createdAt_idx" ON "ClassifiedComment"("postId", "deletedAt", "createdAt");
CREATE INDEX "ClassifiedComment_authorId_createdAt_idx" ON "ClassifiedComment"("authorId", "createdAt");
CREATE INDEX "ClassifiedComment_parentId_idx" ON "ClassifiedComment"("parentId");

CREATE TABLE "ClassifiedCommentLike" (
  "commentId" TEXT NOT NULL REFERENCES "ClassifiedComment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("commentId", "customerId")
);
CREATE INDEX "ClassifiedCommentLike_customerId_createdAt_idx" ON "ClassifiedCommentLike"("customerId", "createdAt");

-- Photos on board posts (at most four per post, enforced by the API). Files are never served statically.
CREATE TABLE "ClassifiedImage" (
  "id" TEXT PRIMARY KEY,
  "postId" TEXT NOT NULL REFERENCES "ClassifiedPost"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "path" TEXT NOT NULL CHECK ("path" ~ '^uploads/classifieds/[a-f0-9]{32}/[a-f0-9-]{36}[.](jpg|png|webp)$'),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3)
);
CREATE INDEX "ClassifiedImage_postId_deletedAt_createdAt_idx" ON "ClassifiedImage"("postId", "deletedAt", "createdAt");

-- Marketplace seller operations; additive parity with the existing database upgrade.
-- AlterTable
ALTER TABLE "PartnerStore" ADD COLUMN     "logoPath" TEXT,
ADD COLUMN     "operationsContact" TEXT,
ADD COLUMN     "ownerCustomerId" TEXT,
ADD COLUMN     "ownerPaused" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "sellerOrderId" TEXT;

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "sellerCustomerId" TEXT,
ADD COLUMN     "sellerOperationKey" TEXT;

-- CreateTable
CREATE TABLE "SellerOrder" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sellerKey" TEXT NOT NULL,
    "partnerStoreId" TEXT,
    "sellerName" TEXT NOT NULL,
    "managedBySeller" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "subtotal" INTEGER NOT NULL,
    "shippingFee" INTEGER NOT NULL DEFAULT 0,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL,
    "voucherCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "SellerOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartnerVoucher" (
    "id" TEXT NOT NULL,
    "partnerStoreId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "minimum" INTEGER NOT NULL DEFAULT 0,
    "quantityLimit" INTEGER NOT NULL DEFAULT 0,
    "accountLimit" INTEGER NOT NULL DEFAULT 1 CONSTRAINT "PartnerVoucher_accountLimit_nonnegative" CHECK ("accountLimit" >= 0),
  "active" BOOLEAN NOT NULL DEFAULT false,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),

    CONSTRAINT "PartnerVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SellerOrder_partnerStoreId_status_completedAt_idx" ON "SellerOrder"("partnerStoreId", "status", "completedAt");

-- CreateIndex
CREATE INDEX "SellerOrder_partnerStoreId_voucherCode_status_idx" ON "SellerOrder"("partnerStoreId", "voucherCode", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SellerOrder_orderId_sellerKey_key" ON "SellerOrder"("orderId", "sellerKey");

-- CreateIndex
CREATE UNIQUE INDEX "PartnerVoucher_partnerStoreId_code_key" ON "PartnerVoucher"("partnerStoreId", "code");

-- BEGIN PARTNER_VOUCHER_WALLET_DDL
CREATE TABLE "SavedPartnerVoucher" (
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "partnerVoucherId" TEXT NOT NULL REFERENCES "PartnerVoucher"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("customerId", "partnerVoucherId")
);
CREATE INDEX "SavedPartnerVoucher_partnerVoucherId_idx" ON "SavedPartnerVoucher"("partnerVoucherId");
-- END PARTNER_VOUCHER_WALLET_DDL

-- CreateIndex
CREATE UNIQUE INDEX "PartnerStore_ownerCustomerId_key" ON "PartnerStore"("ownerCustomerId");

-- CreateIndex
CREATE INDEX "OrderItem_sellerOrderId_idx" ON "OrderItem"("sellerOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_sellerCustomerId_sellerOperationKey_key" ON "StockMovement"("sellerCustomerId", "sellerOperationKey");

-- AddForeignKey
ALTER TABLE "PartnerStore" ADD CONSTRAINT "PartnerStore_ownerCustomerId_fkey" FOREIGN KEY ("ownerCustomerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_sellerOrderId_fkey" FOREIGN KEY ("sellerOrderId") REFERENCES "SellerOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerOrder" ADD CONSTRAINT "SellerOrder_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerOrder" ADD CONSTRAINT "SellerOrder_partnerStoreId_fkey" FOREIGN KEY ("partnerStoreId") REFERENCES "PartnerStore"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerVoucher" ADD CONSTRAINT "PartnerVoucher_partnerStoreId_fkey" FOREIGN KEY ("partnerStoreId") REFERENCES "PartnerStore"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- BEGIN PREPAID_CARD_ADDITIVE_DDL
-- Thẻ trả trước: additive DDL. Existing commerce Orders default to no prepaid usage.
ALTER TABLE "Order" ADD COLUMN "prepaidAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD CONSTRAINT "Order_prepaidAmount_bounds" CHECK ("prepaidAmount" >= 0 AND ("prepaidAmount" = 0 OR "prepaidAmount" <= "total"));

CREATE TABLE "PrepaidPlan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "faceValue" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PrepaidPlan_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PrepaidPlan_amounts" CHECK ("faceValue" > 0 AND "price" > 0 AND "price" <= "faceValue")
);

CREATE TABLE "PrepaidPurchase" (
    "recipientId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "buyerCustomerId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "faceValue" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "paymentReference" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "confirmedByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PrepaidPurchase_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PrepaidPurchase_amounts" CHECK ("faceValue" > 0 AND "price" > 0 AND "price" <= "faceValue"),
    CONSTRAINT "PrepaidPurchase_mode" CHECK ("mode" IN ('self','gift')),
    CONSTRAINT "PrepaidPurchase_confirmation" CHECK (
        ("status" IN ('PENDING','CANCELLED','EXPIRED') AND "paymentReference" IS NULL AND "confirmedAt" IS NULL AND "confirmedByStaffId" IS NULL)
        OR ("status" = 'CONFIRMED' AND "paymentReference" IS NOT NULL AND "confirmedAt" IS NOT NULL AND "confirmedByStaffId" IS NOT NULL)
    ),
    CONSTRAINT "PrepaidPurchase_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PrepaidPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PrepaidPurchase_buyerCustomerId_fkey" FOREIGN KEY ("buyerCustomerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PrepaidPurchase_confirmedByStaffId_fkey" FOREIGN KEY ("confirmedByStaffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PrepaidPurchase_paymentReference_key" ON "PrepaidPurchase"("paymentReference");
CREATE UNIQUE INDEX "PrepaidPurchase_buyerCustomerId_key_key" ON "PrepaidPurchase"("buyerCustomerId","key");
CREATE INDEX "PrepaidPurchase_buyerCustomerId_createdAt_idx" ON "PrepaidPurchase"("buyerCustomerId","createdAt");
CREATE INDEX "PrepaidPurchase_status_createdAt_idx" ON "PrepaidPurchase"("status","createdAt");

CREATE TABLE "PrepaidCard" (
    "fullPriceOnly" BOOLEAN NOT NULL DEFAULT FALSE,
    "linkIssuedAt" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "suspended" BOOLEAN NOT NULL DEFAULT FALSE,
    "reversed" BOOLEAN NOT NULL DEFAULT FALSE,
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "ownerCustomerId" TEXT,
    "faceValue" INTEGER NOT NULL,
    "balance" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    CONSTRAINT "PrepaidCard_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PrepaidCard_balance_bounds" CHECK ("faceValue" > 0 AND "balance" >= 0 AND "balance" <= "faceValue"),
    CONSTRAINT "PrepaidCard_claim" CHECK (("claimedAt" IS NULL) = ("ownerCustomerId" IS NULL)),
    CONSTRAINT "PrepaidCard_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "PrepaidPurchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PrepaidCard_ownerCustomerId_fkey" FOREIGN KEY ("ownerCustomerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PrepaidCard_purchaseId_key" ON "PrepaidCard"("purchaseId");
CREATE INDEX "PrepaidCard_ownerCustomerId_createdAt_idx" ON "PrepaidCard"("ownerCustomerId","createdAt");

CREATE TABLE "PrepaidEntry" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "orderId" TEXT,
    "kind" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PrepaidEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PrepaidEntry_kind_amount" CHECK (
        ("kind" = 'REVERSAL' AND "orderId" IS NULL AND "amount" < 0)
        OR ("kind" = 'ISSUE' AND "orderId" IS NULL AND "amount" > 0)
        OR ("kind" = 'DEBIT' AND "orderId" IS NOT NULL AND "amount" < 0)
        OR ("kind" = 'REFUND' AND "orderId" IS NOT NULL AND "amount" > 0)
    ),
    CONSTRAINT "PrepaidEntry_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "PrepaidCard"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PrepaidEntry_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PrepaidEntry_cardId_orderId_kind_key" ON "PrepaidEntry"("cardId","orderId","kind");
CREATE UNIQUE INDEX "PrepaidEntry_one_issue_per_card" ON "PrepaidEntry"("cardId") WHERE "kind" = 'ISSUE';
CREATE INDEX "PrepaidEntry_cardId_createdAt_idx" ON "PrepaidEntry"("cardId","createdAt");
CREATE INDEX "PrepaidEntry_orderId_idx" ON "PrepaidEntry"("orderId");
-- END PREPAID_CARD_ADDITIVE_DDL

-- Additive schema shared by fresh bootstrap and non-destructive production sync.
-- BEGIN PRODUCTION_ADDITIVE_COLUMNS
ALTER TABLE "GroupOrder" ADD COLUMN IF NOT EXISTS "memberAllocationSnapshot" JSONB;
-- END PRODUCTION_ADDITIVE_COLUMNS

-- Production performance & query-plan indexes (parity with schema.prisma)
-- BEGIN PRODUCTION_PERFORMANCE_INDEXES
CREATE INDEX IF NOT EXISTS "Product_active_id_idx" ON "Product"("active", "id");
CREATE INDEX IF NOT EXISTS "SellerOrder_status_completedAt_idx" ON "SellerOrder"("status", "completedAt");
CREATE INDEX IF NOT EXISTS "ComboItem_productId_idx" ON "ComboItem"("productId");
CREATE INDEX IF NOT EXISTS "StaffSession_expiresAt_idx" ON "StaffSession"("expiresAt");
CREATE INDEX IF NOT EXISTS "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");
CREATE INDEX IF NOT EXISTS "StockReceipt_createdAt_id_idx" ON "StockReceipt"("createdAt", "id");
CREATE INDEX IF NOT EXISTS "StockMovement_createdAt_id_idx" ON "StockMovement"("createdAt", "id");
CREATE INDEX IF NOT EXISTS "CartItem_productId_idx" ON "CartItem"("productId");
CREATE INDEX IF NOT EXISTS "WishlistItem_productId_idx" ON "WishlistItem"("productId");
CREATE INDEX IF NOT EXISTS "CustomerNotification_customerId_kind_idx" ON "CustomerNotification"("customerId", "kind");
CREATE INDEX IF NOT EXISTS "PrepaidPurchase_status_expiresAt_idx" ON "PrepaidPurchase"("status", "expiresAt");
CREATE INDEX IF NOT EXISTS "PrepaidPurchase_planId_idx" ON "PrepaidPurchase"("planId");
CREATE INDEX IF NOT EXISTS "PrepaidPurchase_recipientId_idx" ON "PrepaidPurchase"("recipientId");
CREATE INDEX IF NOT EXISTS "PrepaidPurchase_confirmedByStaffId_idx" ON "PrepaidPurchase"("confirmedByStaffId");
CREATE INDEX IF NOT EXISTS "PrepaidEntry_createdAt_id_idx" ON "PrepaidEntry"("createdAt", "id");
-- END PRODUCTION_PERFORMANCE_INDEXES

-- BEGIN STOREFRONT_SETTINGS_DDL
CREATE TABLE public."StorefrontSettings" (
  "id" INTEGER PRIMARY KEY DEFAULT 1,
  "notFoundDesign" TEXT NOT NULL DEFAULT 'lac-quay',
  "giftConcept" TEXT NOT NULL DEFAULT 'break-club',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StorefrontSettings_singleton" CHECK ("id" = 1),
  CONSTRAINT "StorefrontSettings_design" CHECK ("notFoundDesign" IN ('ai-snack-finder', 'smart-recovery', 'missing-snack', 'lac-quay')),
  CONSTRAINT "StorefrontSettings_gift_concept" CHECK ("giftConcept" IN ('break-club', 'hero-arena')),
  CONSTRAINT "StorefrontSettings_revision_positive" CHECK ("revision" > 0)
);
-- END STOREFRONT_SETTINGS_DDL
