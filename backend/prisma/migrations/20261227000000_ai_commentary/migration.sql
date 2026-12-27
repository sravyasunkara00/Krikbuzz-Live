-- Additive only: one new table for AI commentary. No existing table or row is changed.
CREATE TABLE "AiCommentary" (
    "deliveryId" INTEGER NOT NULL,
    "matchId" TEXT NOT NULL,
    "text" VARCHAR(400) NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiCommentary_pkey" PRIMARY KEY ("deliveryId")
);
CREATE INDEX "AiCommentary_matchId_deliveryId_idx" ON "AiCommentary"("matchId", "deliveryId");
ALTER TABLE "AiCommentary" ADD CONSTRAINT "AiCommentary_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "BallDelivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
