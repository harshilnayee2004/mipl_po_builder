-- AlterTable: Phase 5 fix 1 — marks POs whose GST split was actually stored
-- by the server. Existing (old) POs default to false and are not recalculated.
ALTER TABLE "purchase_orders" ADD COLUMN     "gstSplitStored" BOOLEAN NOT NULL DEFAULT false;
