-- DropForeignKey
ALTER TABLE "MatchResult" DROP CONSTRAINT "MatchResult_winnerId_fkey";

-- AlterTable
ALTER TABLE "BallDelivery" ADD COLUMN     "bowlerId" INTEGER;

-- AlterTable
ALTER TABLE "Innings" ADD COLUMN     "bowlerId" INTEGER,
ADD COLUMN     "nonStrikerId" INTEGER,
ADD COLUMN     "strikerId" INTEGER;

-- AlterTable
ALTER TABLE "MatchResult" ALTER COLUMN "winnerId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "MatchResult" ADD CONSTRAINT "MatchResult_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;
