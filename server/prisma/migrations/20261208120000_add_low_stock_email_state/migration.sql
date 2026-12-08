-- CreateTable
CREATE TABLE "low_stock_email_states" (
    "id" TEXT NOT NULL,
    "lastSentDateIST" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "low_stock_email_states_pkey" PRIMARY KEY ("id")
);
