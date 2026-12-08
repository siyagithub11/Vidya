-- CreateEnum
CREATE TYPE "FeeHeadKind" AS ENUM ('CHARGE', 'CONCESSION', 'FINE');

-- AlterEnum
ALTER TYPE "PaymentMode" ADD VALUE 'CARD';

-- AlterTable
ALTER TABLE "academic_sessions" ADD COLUMN     "billed_through" TEXT;

-- AlterTable
ALTER TABLE "fee_heads" ADD COLUMN     "is_tuition" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "kind" "FeeHeadKind" NOT NULL DEFAULT 'CHARGE',
ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "transport_only" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "fine_waived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "voided_by_id" TEXT;

-- AlterTable
ALTER TABLE "schools" ADD COLUMN     "late_fine_max_paise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "late_fine_per_week_paise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sibling_discount_pct" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "transport" BOOLEAN NOT NULL DEFAULT false;
