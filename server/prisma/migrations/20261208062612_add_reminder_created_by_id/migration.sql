-- AlterTable
ALTER TABLE "reminders" ADD COLUMN     "createdById" TEXT;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill existing reminders to the first admin user
UPDATE "reminders"
SET "createdById" = (
  SELECT "id" FROM "users" WHERE "isAdmin" = true ORDER BY "createdAt" ASC LIMIT 1
)
WHERE "createdById" IS NULL;
