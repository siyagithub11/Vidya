-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "fine_of_id" TEXT,
ADD COLUMN     "fine_settled_paise" INTEGER NOT NULL DEFAULT 0;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_fine_of_id_fkey" FOREIGN KEY ("fine_of_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
