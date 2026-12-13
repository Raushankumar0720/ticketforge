-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'refund_requested';

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "refund_reason" TEXT,
ADD COLUMN     "refund_requested_at" TIMESTAMP(3);
