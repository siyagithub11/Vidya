-- AlterTable
ALTER TABLE "schools" ADD COLUMN     "tc_seq" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "conduct" TEXT,
ADD COLUMN     "left_reason" TEXT,
ADD COLUMN     "tc_dues_paise" INTEGER,
ADD COLUMN     "tc_issued_by_id" TEXT,
ADD COLUMN     "tc_issued_on" DATE,
ADD COLUMN     "tc_no" TEXT,
ADD COLUMN     "tc_override" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "students_school_id_tc_no_key" ON "students"("school_id", "tc_no");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_tc_issued_by_id_fkey" FOREIGN KEY ("tc_issued_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

