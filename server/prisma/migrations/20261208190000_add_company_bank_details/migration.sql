-- AlterTable: Phase 6B step 4 — company bank details for the PO PDF
ALTER TABLE "company_settings" ADD COLUMN     "bankAccountNumber" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankIfscCode" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankName" TEXT NOT NULL DEFAULT '';
