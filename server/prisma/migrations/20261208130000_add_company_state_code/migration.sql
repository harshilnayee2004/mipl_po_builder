-- AlterTable: company state defaults to Gujarat (24)
ALTER TABLE "company_settings" ALTER COLUMN "state" SET DEFAULT 'Gujarat';
ALTER TABLE "company_settings" ADD COLUMN     "stateCode" TEXT NOT NULL DEFAULT '24';

-- Backfill the singleton settings row if it was created with empty state
UPDATE "company_settings" SET "state" = 'Gujarat' WHERE "state" = '';
UPDATE "company_settings" SET "stateCode" = '24' WHERE "stateCode" = '';
