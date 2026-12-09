-- AlterTable
ALTER TABLE "company_settings" ADD COLUMN     "defaultDeliveryTerms" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "defaultPaymentTerms" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "low_stock_email_states" ALTER COLUMN "id" SET DEFAULT 'default';
