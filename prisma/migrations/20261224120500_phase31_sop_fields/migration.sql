-- AlterTable
ALTER TABLE "knowledge_requests" ADD COLUMN     "history_json" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "procedures" ADD COLUMN     "embedding_error" TEXT,
ADD COLUMN     "embedding_status" TEXT NOT NULL DEFAULT 'pending',
ADD COLUMN     "embedding_updated_at" TIMESTAMP(3),
ADD COLUMN     "missing_info_flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "ppe_required" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "prerequisites" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "purpose" TEXT,
ADD COLUMN     "troubleshooting" TEXT[] DEFAULT ARRAY[]::TEXT[];
