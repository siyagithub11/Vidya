-- CreateEnum
CREATE TYPE "AdmissionStatus" AS ENUM ('ENQUIRY', 'VISIT', 'FORM', 'ADMITTED', 'NOT_JOINING');

-- CreateTable
CREATE TABLE "admissions" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "child_name" TEXT NOT NULL,
    "dob" DATE,
    "gender" "Gender",
    "grade" TEXT NOT NULL,
    "rte" BOOLEAN NOT NULL DEFAULT false,
    "transport" BOOLEAN NOT NULL DEFAULT false,
    "guardian_name" TEXT,
    "mother_name" TEXT,
    "phone" TEXT NOT NULL,
    "address" TEXT,
    "previous_school" TEXT,
    "source" TEXT,
    "notes" TEXT,
    "status" "AdmissionStatus" NOT NULL DEFAULT 'ENQUIRY',
    "visit_on" DATE,
    "documents" JSONB NOT NULL DEFAULT '{}',
    "closed_reason" TEXT,
    "student_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "touched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admissions_student_id_key" ON "admissions"("student_id");

-- CreateIndex
CREATE INDEX "admissions_school_id_session_id_status_idx" ON "admissions"("school_id", "session_id", "status");

-- CreateIndex
CREATE INDEX "admissions_school_id_phone_idx" ON "admissions"("school_id", "phone");

-- AddForeignKey
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
