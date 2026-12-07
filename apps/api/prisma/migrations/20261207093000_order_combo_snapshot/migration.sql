CREATE TABLE "OrderCombo" (
 "orderId" TEXT NOT NULL,
 "comboId" TEXT NOT NULL,
 "name" TEXT NOT NULL,
 "quantity" INTEGER NOT NULL,
 "unitPrice" INTEGER NOT NULL,
 CONSTRAINT "OrderCombo_pkey" PRIMARY KEY ("orderId","comboId"),
 CONSTRAINT "OrderCombo_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "OrderCombo_comboId_fkey" FOREIGN KEY ("comboId") REFERENCES "Combo"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "OrderCombo_comboId_idx" ON "OrderCombo"("comboId");
