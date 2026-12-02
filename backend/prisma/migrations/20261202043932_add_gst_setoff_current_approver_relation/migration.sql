-- AddForeignKey
ALTER TABLE "gst_setoff_calculations" ADD CONSTRAINT "gst_setoff_calculations_currentApproverId_fkey" FOREIGN KEY ("currentApproverId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
