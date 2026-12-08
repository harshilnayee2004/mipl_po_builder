-- AlterTable: Phase 6B step 3 — HSN/SAC codes on products and PO lines
ALTER TABLE "products" ADD COLUMN     "hsnCode" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "po_items" ADD COLUMN     "hsnCode" TEXT NOT NULL DEFAULT '';
