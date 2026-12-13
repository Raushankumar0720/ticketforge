-- AlterTable
ALTER TABLE "audit_log" ADD COLUMN     "org_id" TEXT;

-- CreateIndex
CREATE INDEX "audit_log_org_id_created_at_idx" ON "audit_log"("org_id", "created_at");

-- CreateIndex
CREATE INDEX "bookings_ticket_type_id_status_idx" ON "bookings"("ticket_type_id", "status");

-- CreateIndex
CREATE INDEX "bookings_buyer_contact_idx" ON "bookings"("buyer_contact");

-- CreateIndex
CREATE INDEX "bookings_expires_at_idx" ON "bookings"("expires_at");

-- CreateIndex
CREATE INDEX "checkins_booking_id_sync_status_idx" ON "checkins"("booking_id", "sync_status");

-- CreateIndex
CREATE INDEX "payments_booking_id_status_idx" ON "payments"("booking_id", "status");

-- CreateIndex
CREATE INDEX "payments_settled_at_idx" ON "payments"("settled_at");
