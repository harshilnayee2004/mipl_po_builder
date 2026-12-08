-- AlterTable: Phase 5 step 2 GST split columns (additive; existing POs keep
-- their stored totals, new columns default to 0 / INTRA and are only
-- populated by the server calculation at finalise).
ALTER TABLE "purchase_orders" ADD COLUMN     "cgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "igstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "sgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "taxType" TEXT NOT NULL DEFAULT 'INTRA',
ADD COLUMN     "vendorStateCode" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "po_items" ADD COLUMN     "cgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "igstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "sgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;
