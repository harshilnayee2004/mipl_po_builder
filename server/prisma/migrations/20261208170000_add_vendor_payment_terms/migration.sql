-- AlterTable: Phase 6B step 1 — vendor payment terms (free text)
ALTER TABLE "vendors" ADD COLUMN     "paymentTerms" TEXT NOT NULL DEFAULT '';
