-- CreateEnum
CREATE TYPE "GstTaxType" AS ENUM ('CGST', 'SGST', 'IGST', 'CESS');

-- CreateEnum
CREATE TYPE "GstHeadCategory" AS ENUM ('INPUT', 'OUTPUT');

-- CreateEnum
CREATE TYPE "GstSalesSourceType" AS ENUM ('AUTO_BILLING', 'MANUAL', 'EXCEL_IMPORT');

-- CreateEnum
CREATE TYPE "GstPurchaseSourceType" AS ENUM ('AUTO_GRN', 'AUTO_SUBCONTRACTOR', 'MANUAL', 'EXCEL_IMPORT');

-- CreateEnum
CREATE TYPE "GstPurchaseCategory" AS ENUM ('MATERIAL', 'SERVICE', 'SUBCONTRACTOR', 'OTHER');

-- CreateEnum
CREATE TYPE "GstItcEligibility" AS ENUM ('ELIGIBLE', 'INELIGIBLE', 'PARTIALLY_ELIGIBLE', 'PENDING_VERIFICATION');

-- CreateEnum
CREATE TYPE "GstTransactionStatus" AS ENUM ('ACTIVE', 'CANCELLED_AT_SOURCE');

-- CreateEnum
CREATE TYPE "GstDetailsStatus" AS ENUM ('COMPLETE', 'PENDING');

-- CreateEnum
CREATE TYPE "GstImportModule" AS ENUM ('SALES', 'PURCHASE', 'GSTR2B');

-- CreateEnum
CREATE TYPE "GstMatchStatus" AS ENUM ('MATCHED', 'MISSING_IN_GSTR2B', 'MISSING_IN_HR_APP', 'AMOUNT_MISMATCH', 'INVOICE_NUMBER_MISMATCH', 'DUPLICATE_INVOICE', 'PENDING_VERIFICATION');

-- CreateEnum
CREATE TYPE "GstSetoffStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'LOCKED');

-- CreateEnum
CREATE TYPE "GstDocType" AS ENUM ('GST_SETOFF');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ModuleName" ADD VALUE 'GST_DASHBOARD';
ALTER TYPE "ModuleName" ADD VALUE 'GST_SALES';
ALTER TYPE "ModuleName" ADD VALUE 'GST_PURCHASES';
ALTER TYPE "ModuleName" ADD VALUE 'GST_SETOFF';
ALTER TYPE "ModuleName" ADD VALUE 'GST_RECONCILIATION';
ALTER TYPE "ModuleName" ADD VALUE 'GST_PAYMENTS';
ALTER TYPE "ModuleName" ADD VALUE 'GST_HEADS';
ALTER TYPE "ModuleName" ADD VALUE 'GST_SETTINGS';

-- AlterTable
ALTER TABLE "billing_items" ADD COLUMN     "cgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "costCodeId" TEXT,
ADD COLUMN     "customerGstin" TEXT,
ADD COLUMN     "gstRate" DECIMAL(5,2),
ADD COLUMN     "igstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "placeOfSupply" TEXT,
ADD COLUMN     "sgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "goods_received_notes" ADD COLUMN     "supplierInvoiceDate" TIMESTAMP(3),
ADD COLUMN     "supplierInvoiceNumber" TEXT;

-- AlterTable
ALTER TABLE "grn_items" ADD COLUMN     "cgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "igstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "sgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "gst_registrations" (
    "id" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "tradeName" TEXT,
    "stateName" TEXT NOT NULL,
    "stateCode" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gst_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_heads" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" "GstHeadCategory" NOT NULL,
    "taxType" "GstTaxType" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gst_heads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_sales_transactions" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "costCodeId" TEXT,
    "gstMonth" INTEGER NOT NULL,
    "gstYear" INTEGER NOT NULL,
    "sourceType" "GstSalesSourceType" NOT NULL,
    "sourceBillingItemId" TEXT,
    "status" "GstTransactionStatus" NOT NULL DEFAULT 'ACTIVE',
    "invoiceNumber" TEXT,
    "invoiceDate" TIMESTAMP(3),
    "customerName" TEXT,
    "customerGstin" TEXT,
    "placeOfSupply" TEXT,
    "description" TEXT,
    "taxableAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gstRate" DECIMAL(5,2),
    "cgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalGstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "invoiceTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "supportingDocUrl" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gst_sales_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_purchase_transactions" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "costCodeId" TEXT,
    "gstMonth" INTEGER NOT NULL,
    "gstYear" INTEGER NOT NULL,
    "sourceType" "GstPurchaseSourceType" NOT NULL,
    "sourceGrnItemId" TEXT,
    "sourceSubcontractorBillId" TEXT,
    "status" "GstTransactionStatus" NOT NULL DEFAULT 'ACTIVE',
    "purchaseCategory" "GstPurchaseCategory" NOT NULL,
    "supplierName" TEXT,
    "supplierGstin" TEXT,
    "supplierInvoiceNumber" TEXT,
    "supplierInvoiceDate" TIMESTAMP(3),
    "description" TEXT,
    "taxableAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gstRate" DECIMAL(5,2),
    "cgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalGstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "invoiceTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tdsAmount" DECIMAL(14,2),
    "itcEligibility" "GstItcEligibility" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "rcmApplicable" BOOLEAN NOT NULL DEFAULT false,
    "gstDetailsStatus" "GstDetailsStatus" NOT NULL DEFAULT 'COMPLETE',
    "remarks" TEXT,
    "supportingDocUrl" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gst_purchase_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_import_batches" (
    "id" TEXT NOT NULL,
    "module" "GstImportModule" NOT NULL,
    "fileName" TEXT NOT NULL,
    "registrationId" TEXT,
    "gstMonth" INTEGER,
    "gstYear" INTEGER,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "imported" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "errorReportUrl" TEXT,
    "importedById" TEXT NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gst_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_reconciliation_records" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "gstMonth" INTEGER NOT NULL,
    "gstYear" INTEGER NOT NULL,
    "purchaseTransactionId" TEXT,
    "gstr2bSupplierGstin" TEXT,
    "gstr2bInvoiceNumber" TEXT,
    "gstr2bInvoiceDate" TIMESTAMP(3),
    "gstr2bTaxableAmount" DECIMAL(14,2),
    "gstr2bCgstAmount" DECIMAL(14,2),
    "gstr2bSgstAmount" DECIMAL(14,2),
    "gstr2bIgstAmount" DECIMAL(14,2),
    "matchStatus" "GstMatchStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "importBatchId" TEXT,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gst_reconciliation_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_itc_ledger" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "gstMonth" INTEGER NOT NULL,
    "gstYear" INTEGER NOT NULL,
    "taxHead" "GstTaxType" NOT NULL,
    "openingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currentMonthEligible" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "itcReversal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "itcReclaim" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "closingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gst_itc_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_setoff_calculations" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "gstMonth" INTEGER NOT NULL,
    "gstYear" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "status" "GstSetoffStatus" NOT NULL DEFAULT 'DRAFT',
    "outputCgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "outputSgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "outputIgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "openingItcCgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "openingItcSgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "openingItcIgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currentItcCgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currentItcSgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currentItcIgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "ineligibleItc" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "itcReversal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "itcReclaim" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "setoffMatrix" JSONB,
    "balancePayableCgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "balancePayableSgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "balancePayableIgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "closingItcCgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "closingItcSgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "closingItcIgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currentApproverId" TEXT,
    "submittedById" TEXT,
    "submittedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "reopenedFromId" TEXT,
    "reopenReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gst_setoff_calculations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_payment_register" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "gstReturnMonth" INTEGER NOT NULL,
    "gstReturnYear" INTEGER NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "challanNumber" TEXT,
    "igstPaid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "cgstPaid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgstPaid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "interest" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "lateFees" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "otherAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "proofUrl" TEXT,
    "remarks" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gst_payment_register_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gst_approvals" (
    "id" TEXT NOT NULL,
    "documentType" "GstDocType" NOT NULL,
    "documentId" TEXT NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "actedById" TEXT,
    "comments" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gst_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "gst_registrations_gstin_key" ON "gst_registrations"("gstin");

-- CreateIndex
CREATE UNIQUE INDEX "gst_heads_name_category_key" ON "gst_heads"("name", "category");

-- CreateIndex
CREATE UNIQUE INDEX "gst_sales_transactions_sourceBillingItemId_key" ON "gst_sales_transactions"("sourceBillingItemId");

-- CreateIndex
CREATE INDEX "gst_sales_transactions_registrationId_idx" ON "gst_sales_transactions"("registrationId");

-- CreateIndex
CREATE INDEX "gst_sales_transactions_projectId_idx" ON "gst_sales_transactions"("projectId");

-- CreateIndex
CREATE INDEX "gst_sales_transactions_gstMonth_gstYear_idx" ON "gst_sales_transactions"("gstMonth", "gstYear");

-- CreateIndex
CREATE INDEX "gst_sales_transactions_status_idx" ON "gst_sales_transactions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "gst_purchase_transactions_sourceGrnItemId_key" ON "gst_purchase_transactions"("sourceGrnItemId");

-- CreateIndex
CREATE UNIQUE INDEX "gst_purchase_transactions_sourceSubcontractorBillId_key" ON "gst_purchase_transactions"("sourceSubcontractorBillId");

-- CreateIndex
CREATE INDEX "gst_purchase_transactions_registrationId_idx" ON "gst_purchase_transactions"("registrationId");

-- CreateIndex
CREATE INDEX "gst_purchase_transactions_projectId_idx" ON "gst_purchase_transactions"("projectId");

-- CreateIndex
CREATE INDEX "gst_purchase_transactions_gstMonth_gstYear_idx" ON "gst_purchase_transactions"("gstMonth", "gstYear");

-- CreateIndex
CREATE INDEX "gst_purchase_transactions_status_idx" ON "gst_purchase_transactions"("status");

-- CreateIndex
CREATE INDEX "gst_import_batches_module_idx" ON "gst_import_batches"("module");

-- CreateIndex
CREATE INDEX "gst_reconciliation_records_registrationId_gstMonth_gstYear_idx" ON "gst_reconciliation_records"("registrationId", "gstMonth", "gstYear");

-- CreateIndex
CREATE INDEX "gst_reconciliation_records_matchStatus_idx" ON "gst_reconciliation_records"("matchStatus");

-- CreateIndex
CREATE UNIQUE INDEX "gst_itc_ledger_registrationId_gstMonth_gstYear_taxHead_key" ON "gst_itc_ledger"("registrationId", "gstMonth", "gstYear", "taxHead");

-- CreateIndex
CREATE UNIQUE INDEX "gst_setoff_calculations_reopenedFromId_key" ON "gst_setoff_calculations"("reopenedFromId");

-- CreateIndex
CREATE UNIQUE INDEX "gst_setoff_calculations_registrationId_gstMonth_gstYear_ver_key" ON "gst_setoff_calculations"("registrationId", "gstMonth", "gstYear", "version");

-- CreateIndex
CREATE INDEX "gst_payment_register_registrationId_gstReturnMonth_gstRetur_idx" ON "gst_payment_register"("registrationId", "gstReturnMonth", "gstReturnYear");

-- CreateIndex
CREATE INDEX "gst_approvals_documentType_documentId_idx" ON "gst_approvals"("documentType", "documentId");

-- AddForeignKey
ALTER TABLE "billing_items" ADD CONSTRAINT "billing_items_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_registrations" ADD CONSTRAINT "gst_registrations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_heads" ADD CONSTRAINT "gst_heads_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_heads" ADD CONSTRAINT "gst_heads_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_sales_transactions" ADD CONSTRAINT "gst_sales_transactions_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "gst_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_sales_transactions" ADD CONSTRAINT "gst_sales_transactions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_sales_transactions" ADD CONSTRAINT "gst_sales_transactions_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_sales_transactions" ADD CONSTRAINT "gst_sales_transactions_sourceBillingItemId_fkey" FOREIGN KEY ("sourceBillingItemId") REFERENCES "billing_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_purchase_transactions" ADD CONSTRAINT "gst_purchase_transactions_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "gst_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_purchase_transactions" ADD CONSTRAINT "gst_purchase_transactions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_purchase_transactions" ADD CONSTRAINT "gst_purchase_transactions_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_purchase_transactions" ADD CONSTRAINT "gst_purchase_transactions_sourceGrnItemId_fkey" FOREIGN KEY ("sourceGrnItemId") REFERENCES "grn_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_purchase_transactions" ADD CONSTRAINT "gst_purchase_transactions_sourceSubcontractorBillId_fkey" FOREIGN KEY ("sourceSubcontractorBillId") REFERENCES "subcontractor_bills"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_import_batches" ADD CONSTRAINT "gst_import_batches_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_reconciliation_records" ADD CONSTRAINT "gst_reconciliation_records_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "gst_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_reconciliation_records" ADD CONSTRAINT "gst_reconciliation_records_purchaseTransactionId_fkey" FOREIGN KEY ("purchaseTransactionId") REFERENCES "gst_purchase_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_reconciliation_records" ADD CONSTRAINT "gst_reconciliation_records_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_itc_ledger" ADD CONSTRAINT "gst_itc_ledger_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "gst_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_setoff_calculations" ADD CONSTRAINT "gst_setoff_calculations_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "gst_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_setoff_calculations" ADD CONSTRAINT "gst_setoff_calculations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_setoff_calculations" ADD CONSTRAINT "gst_setoff_calculations_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_setoff_calculations" ADD CONSTRAINT "gst_setoff_calculations_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_setoff_calculations" ADD CONSTRAINT "gst_setoff_calculations_reopenedFromId_fkey" FOREIGN KEY ("reopenedFromId") REFERENCES "gst_setoff_calculations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_payment_register" ADD CONSTRAINT "gst_payment_register_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "gst_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_payment_register" ADD CONSTRAINT "gst_payment_register_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gst_approvals" ADD CONSTRAINT "gst_approvals_actedById_fkey" FOREIGN KEY ("actedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
