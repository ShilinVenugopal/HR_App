-- DropForeignKey
ALTER TABLE "gst_purchase_transactions" DROP CONSTRAINT "gst_purchase_transactions_sourceGrnItemId_fkey";

-- DropForeignKey
ALTER TABLE "gst_purchase_transactions" DROP CONSTRAINT "gst_purchase_transactions_sourceSubcontractorBillId_fkey";

-- DropForeignKey
ALTER TABLE "gst_sales_transactions" DROP CONSTRAINT "gst_sales_transactions_sourceBillingItemId_fkey";
