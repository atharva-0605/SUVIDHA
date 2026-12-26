-- Enable pgvector extension for persistent factory-scoped embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "ProcedureStatus" AS ENUM ('draft', 'verified', 'rejected');

-- CreateEnum
CREATE TYPE "JobLifecycleStatus" AS ENUM ('Requested', 'Accepted', 'In Progress', 'Completed', 'Payment Released', 'Cancelled');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('unfunded', 'held', 'released');

-- CreateTable
CREATE TABLE "procedures" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "created_by_user_id" TEXT,
    "task" TEXT NOT NULL,
    "machine_or_area" TEXT NOT NULL,
    "machine_tag" TEXT NOT NULL,
    "worker_name" TEXT NOT NULL,
    "worker_role" TEXT,
    "language" TEXT NOT NULL DEFAULT 'English',
    "original_transcript" TEXT,
    "english_transcript" TEXT,
    "detected_language" TEXT,
    "warnings" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tools_required" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "common_mistakes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "efficiency_note" TEXT,
    "efficiency_savings_pct" DOUBLE PRECISION,
    "status" "ProcedureStatus" NOT NULL DEFAULT 'draft',
    "version" INTEGER NOT NULL DEFAULT 1,
    "verified_by" TEXT,
    "verified_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "history_json" JSONB NOT NULL DEFAULT '[]',
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "procedures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procedure_steps" (
    "id" TEXT NOT NULL,
    "procedure_id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "step_number" INTEGER NOT NULL,
    "language_original" TEXT NOT NULL DEFAULT 'English',
    "text_original" TEXT NOT NULL,
    "text_en" TEXT NOT NULL,
    "searchable_content" TEXT NOT NULL,
    "embedding" vector(3072),
    "embedding_model" TEXT,
    "status" "ProcedureStatus" NOT NULL DEFAULT 'draft',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "procedure_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_requests" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "requested_by_user_id" TEXT,
    "requester_name" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "machine_or_area" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'routine',
    "details" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "resolved_procedure_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_records" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "procedure_id" TEXT NOT NULL,
    "user_id" TEXT,
    "kind" TEXT NOT NULL,
    "package_json" JSONB,
    "ai_generated" BOOLEAN NOT NULL DEFAULT false,
    "score_pct" INTEGER,
    "correct_count" INTEGER,
    "total_questions" INTEGER,
    "passed" BOOLEAN,
    "answers_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sound_anomaly_inspections" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "recorded_by_user_id" TEXT,
    "machine_id" TEXT NOT NULL,
    "machine_type" TEXT NOT NULL,
    "features_json" JSONB NOT NULL,
    "baseline_features_json" JSONB NOT NULL,
    "health_score" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "deviation_pct" INTEGER NOT NULL,
    "possible_causes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "suggested_checks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ai_analysis_status" TEXT NOT NULL DEFAULT 'not_required',
    "ai_error" TEXT,
    "disclaimer" TEXT NOT NULL,
    "related_procedures_json" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sound_anomaly_inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "machine_listings" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "machine_type" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "hourly_rate_inr" DOUBLE PRECISION NOT NULL,
    "power_rating_kw" DOUBLE PRECISION NOT NULL,
    "operator_included" BOOLEAN NOT NULL DEFAULT false,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'available',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "machine_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "machine_availability" (
    "id" TEXT NOT NULL,
    "machine_id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "slot_start" TIMESTAMP(3) NOT NULL,
    "slot_end" TIMESTAMP(3) NOT NULL,
    "is_booked" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "machine_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace_bookings" (
    "id" TEXT NOT NULL,
    "machine_id" TEXT NOT NULL,
    "host_factory_id" TEXT NOT NULL,
    "requester_factory_id" TEXT NOT NULL,
    "requested_by_user_id" TEXT,
    "booked_hours" DOUBLE PRECISION NOT NULL,
    "status" "JobLifecycleStatus" NOT NULL DEFAULT 'Requested',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_records" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "host_factory_id" TEXT,
    "booking_id" TEXT,
    "machine_listing_id" TEXT,
    "machine_ref" TEXT NOT NULL,
    "machine_type" TEXT NOT NULL,
    "booked_hours" DOUBLE PRECISION NOT NULL,
    "kwh_per_hour" DOUBLE PRECISION NOT NULL,
    "tariff_per_kwh" DOUBLE PRECISION NOT NULL,
    "energy_kwh" DOUBLE PRECISION NOT NULL,
    "energy_cost" DOUBLE PRECISION NOT NULL,
    "machine_hour_rate" DOUBLE PRECISION NOT NULL,
    "machine_cost" DOUBLE PRECISION NOT NULL,
    "total_cost" DOUBLE PRECISION NOT NULL,
    "co2_kg" DOUBLE PRECISION NOT NULL,
    "procedure_id" TEXT,
    "procedure_task" TEXT,
    "efficiency_savings_pct" DOUBLE PRECISION,
    "kwh_saved" DOUBLE PRECISION,
    "cost_saved_inr" DOUBLE PRECISION,
    "week_label" TEXT NOT NULL,
    "status" "JobLifecycleStatus" NOT NULL DEFAULT 'Requested',
    "status_history_json" JSONB NOT NULL DEFAULT '[]',
    "customer_name" TEXT,
    "source" TEXT NOT NULL DEFAULT 'booking',
    "created_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_reviews" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "host_factory_id" TEXT,
    "machine_ref" TEXT NOT NULL,
    "reviewer_user_id" TEXT,
    "reviewer_name" TEXT,
    "rating" DOUBLE PRECISION NOT NULL,
    "quality" INTEGER NOT NULL,
    "timeliness" INTEGER NOT NULL,
    "communication" INTEGER NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulated_payment_records" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "requester_factory_id" TEXT NOT NULL,
    "host_factory_id" TEXT,
    "amount_inr" DOUBLE PRECISION NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'unfunded',
    "upi_vpa" TEXT,
    "is_simulated" BOOLEAN NOT NULL DEFAULT true,
    "funded_at" TIMESTAMP(3),
    "released_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulated_payment_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "electricity_bill_records" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "uploaded_by_user_id" TEXT,
    "bill_period" TEXT NOT NULL,
    "discom_name" TEXT,
    "consumer_number" TEXT,
    "connected_load_kw" DOUBLE PRECISION,
    "billed_demand_kva" DOUBLE PRECISION,
    "total_kwh" DOUBLE PRECISION NOT NULL,
    "power_factor" DOUBLE PRECISION,
    "pf_penalty_inr" DOUBLE PRECISION,
    "total_amount_inr" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual_entry',
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "electricity_bill_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_metrics" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "bill_id" TEXT,
    "period_label" TEXT NOT NULL,
    "kwh_consumed" DOUBLE PRECISION NOT NULL,
    "peak_demand_kva" DOUBLE PRECISION,
    "power_factor" DOUBLE PRECISION,
    "effective_tariff_inr" DOUBLE PRECISION,
    "scope2_co2_kg" DOUBLE PRECISION NOT NULL,
    "confirmed_by_user_id" TEXT,
    "confirmed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sustainability_assessments" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "created_by_user_id" TEXT,
    "period_label" TEXT NOT NULL,
    "overall_score" DOUBLE PRECISION,
    "energy_efficiency" DOUBLE PRECISION,
    "machine_utilization" DOUBLE PRECISION,
    "waste_and_emissions" DOUBLE PRECISION,
    "scope2_monthly_tons" DOUBLE PRECISION,
    "total_job_kwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_bill_kwh" DOUBLE PRECISION,
    "estimated_savings_inr" DOUBLE PRECISION,
    "cbam_status" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sustainability_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_events" (
    "id" TEXT NOT NULL,
    "factory_id" TEXT NOT NULL,
    "user_id" TEXT,
    "type" TEXT NOT NULL,
    "payload_json" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "system_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "procedures_factory_id_status_idx" ON "procedures"("factory_id", "status");

-- CreateIndex
CREATE INDEX "procedures_factory_id_created_at_idx" ON "procedures"("factory_id", "created_at");

-- CreateIndex
CREATE INDEX "procedure_steps_factory_id_status_idx" ON "procedure_steps"("factory_id", "status");

-- CreateIndex
CREATE INDEX "procedure_steps_procedure_id_idx" ON "procedure_steps"("procedure_id");

-- CreateIndex
CREATE UNIQUE INDEX "procedure_steps_procedure_id_step_number_key" ON "procedure_steps"("procedure_id", "step_number");

-- CreateIndex
CREATE INDEX "knowledge_requests_factory_id_status_idx" ON "knowledge_requests"("factory_id", "status");

-- CreateIndex
CREATE INDEX "training_records_factory_id_procedure_id_idx" ON "training_records"("factory_id", "procedure_id");

-- CreateIndex
CREATE INDEX "training_records_factory_id_kind_idx" ON "training_records"("factory_id", "kind");

-- CreateIndex
CREATE INDEX "sound_anomaly_inspections_factory_id_created_at_idx" ON "sound_anomaly_inspections"("factory_id", "created_at");

-- CreateIndex
CREATE INDEX "machine_listings_factory_id_idx" ON "machine_listings"("factory_id");

-- CreateIndex
CREATE INDEX "machine_listings_is_published_status_idx" ON "machine_listings"("is_published", "status");

-- CreateIndex
CREATE INDEX "machine_availability_machine_id_is_booked_idx" ON "machine_availability"("machine_id", "is_booked");

-- CreateIndex
CREATE INDEX "machine_availability_factory_id_idx" ON "machine_availability"("factory_id");

-- CreateIndex
CREATE INDEX "marketplace_bookings_host_factory_id_idx" ON "marketplace_bookings"("host_factory_id");

-- CreateIndex
CREATE INDEX "marketplace_bookings_requester_factory_id_idx" ON "marketplace_bookings"("requester_factory_id");

-- CreateIndex
CREATE INDEX "marketplace_bookings_machine_id_idx" ON "marketplace_bookings"("machine_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_records_booking_id_key" ON "job_records"("booking_id");

-- CreateIndex
CREATE INDEX "job_records_factory_id_created_at_idx" ON "job_records"("factory_id", "created_at");

-- CreateIndex
CREATE INDEX "job_records_host_factory_id_idx" ON "job_records"("host_factory_id");

-- CreateIndex
CREATE INDEX "job_records_machine_ref_idx" ON "job_records"("machine_ref");

-- CreateIndex
CREATE UNIQUE INDEX "job_reviews_job_id_key" ON "job_reviews"("job_id");

-- CreateIndex
CREATE INDEX "job_reviews_machine_ref_idx" ON "job_reviews"("machine_ref");

-- CreateIndex
CREATE INDEX "job_reviews_factory_id_idx" ON "job_reviews"("factory_id");

-- CreateIndex
CREATE INDEX "job_reviews_host_factory_id_idx" ON "job_reviews"("host_factory_id");

-- CreateIndex
CREATE INDEX "simulated_payment_records_job_id_idx" ON "simulated_payment_records"("job_id");

-- CreateIndex
CREATE INDEX "simulated_payment_records_requester_factory_id_idx" ON "simulated_payment_records"("requester_factory_id");

-- CreateIndex
CREATE INDEX "simulated_payment_records_host_factory_id_idx" ON "simulated_payment_records"("host_factory_id");

-- CreateIndex
CREATE INDEX "electricity_bill_records_factory_id_created_at_idx" ON "electricity_bill_records"("factory_id", "created_at");

-- CreateIndex
CREATE INDEX "utility_metrics_factory_id_confirmed_at_idx" ON "utility_metrics"("factory_id", "confirmed_at");

-- CreateIndex
CREATE INDEX "sustainability_assessments_factory_id_created_at_idx" ON "sustainability_assessments"("factory_id", "created_at");

-- CreateIndex
CREATE INDEX "system_events_factory_id_created_at_idx" ON "system_events"("factory_id", "created_at");

-- CreateIndex
CREATE INDEX "system_events_factory_id_type_idx" ON "system_events"("factory_id", "type");

-- AddForeignKey
ALTER TABLE "procedures" ADD CONSTRAINT "procedures_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedure_steps" ADD CONSTRAINT "procedure_steps_procedure_id_fkey" FOREIGN KEY ("procedure_id") REFERENCES "procedures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedure_steps" ADD CONSTRAINT "procedure_steps_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_requests" ADD CONSTRAINT "knowledge_requests_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_records" ADD CONSTRAINT "training_records_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_records" ADD CONSTRAINT "training_records_procedure_id_fkey" FOREIGN KEY ("procedure_id") REFERENCES "procedures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sound_anomaly_inspections" ADD CONSTRAINT "sound_anomaly_inspections_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "machine_listings" ADD CONSTRAINT "machine_listings_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "machine_availability" ADD CONSTRAINT "machine_availability_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machine_listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_bookings" ADD CONSTRAINT "marketplace_bookings_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machine_listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_bookings" ADD CONSTRAINT "marketplace_bookings_host_factory_id_fkey" FOREIGN KEY ("host_factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_bookings" ADD CONSTRAINT "marketplace_bookings_requester_factory_id_fkey" FOREIGN KEY ("requester_factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_records" ADD CONSTRAINT "job_records_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_records" ADD CONSTRAINT "job_records_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "marketplace_bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_records" ADD CONSTRAINT "job_records_machine_listing_id_fkey" FOREIGN KEY ("machine_listing_id") REFERENCES "machine_listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_reviews" ADD CONSTRAINT "job_reviews_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "job_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulated_payment_records" ADD CONSTRAINT "simulated_payment_records_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "job_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "electricity_bill_records" ADD CONSTRAINT "electricity_bill_records_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_metrics" ADD CONSTRAINT "utility_metrics_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_metrics" ADD CONSTRAINT "utility_metrics_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "electricity_bill_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sustainability_assessments" ADD CONSTRAINT "sustainability_assessments_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_events" ADD CONSTRAINT "system_events_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
