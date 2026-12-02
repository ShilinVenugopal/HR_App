-- CreateEnum
CREATE TYPE "TdsPartyType" AS ENUM ('CUSTOMER', 'VENDOR', 'SUBCONTRACTOR');

-- CreateEnum
CREATE TYPE "TdsSourceType" AS ENUM ('AUTO_BILLING_PAYMENT', 'AUTO_VENDOR_PAYMENT', 'AUTO_SUBCONTRACTOR_PAYMENT', 'MANUAL', 'EXCEL_IMPORT');

-- CreateEnum
CREATE TYPE "TdsTransactionStatus" AS ENUM ('ACTIVE', 'CANCELLED_AT_SOURCE');

-- CreateEnum
CREATE TYPE "TdsReconciliationStatus" AS ENUM ('NOT_RECONCILED', 'PARTIALLY_RECONCILED', 'RECONCILED');

-- CreateEnum
CREATE TYPE "TdsMatchStatus" AS ENUM ('MATCHED', 'MISSING_IN_26AS', 'MISSING_IN_BOOKS', 'AMOUNT_MISMATCH', 'DUPLICATE_ENTRY', 'PENDING_VERIFICATION');

-- CreateEnum
CREATE TYPE "TdsImportModule" AS ENUM ('RECEIVABLE', 'PAYABLE', 'FORM_26AS');

-- CreateEnum
CREATE TYPE "VendorPaymentStatus" AS ENUM ('PROCESSED', 'PAID');

-- AlterEnum
ALTER TYPE "BankSourceModule" ADD VALUE 'VENDOR_PAYMENTS';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ModuleName" ADD VALUE 'TDS_DASHBOARD';
ALTER TYPE "ModuleName" ADD VALUE 'TDS_RECEIVABLE';
ALTER TYPE "ModuleName" ADD VALUE 'TDS_PAYABLE';
ALTER TYPE "ModuleName" ADD VALUE 'TDS_RECONCILIATION';
ALTER TYPE "ModuleName" ADD VALUE 'TDS_DEPOSITS';

-- AlterTable
ALTER TABLE "billing_payments" ADD COLUMN     "tdsPercentage" DECIMAL(5,2),
ADD COLUMN     "tdsSection" TEXT;

-- AlterTable
ALTER TABLE "subcontractor_bills" ADD COLUMN     "tdsSection" TEXT;

-- CreateTable
CREATE TABLE "tds_receivables" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceType" "TdsSourceType" NOT NULL,
    "sourceBillingPaymentId" TEXT,
    "status" "TdsTransactionStatus" NOT NULL DEFAULT 'ACTIVE',
    "customerName" TEXT NOT NULL,
    "invoiceNumber" TEXT,
    "invoiceDate" TIMESTAMP(3),
    "invoiceAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paymentReceived" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tdsSection" TEXT,
    "tdsPercentage" DECIMAL(5,2),
    "tdsDeductedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paymentDate" TIMESTAMP(3),
    "financialYear" INTEGER NOT NULL,
    "reconciliationStatus" "TdsReconciliationStatus" NOT NULL DEFAULT 'NOT_RECONCILED',
    "remarks" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tds_receivables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_bills" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "invoiceAmount" DECIMAL(14,2) NOT NULL,
    "tdsSection" TEXT,
    "tdsPercentage" DECIMAL(5,2),
    "tdsAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tdsCalculationMode" "TdsCalculationMode" NOT NULL DEFAULT 'AUTO',
    "netPayableAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "financialYear" INTEGER NOT NULL,
    "remarks" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_payment_transactions" (
    "id" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "amountProcessed" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tdsAmountDeducted" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paymentReference" TEXT,
    "remarks" TEXT,
    "status" "VendorPaymentStatus" NOT NULL DEFAULT 'PROCESSED',
    "bankAccountId" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tds_payables" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "partyType" "TdsPartyType" NOT NULL,
    "partyName" TEXT NOT NULL,
    "sourceType" "TdsSourceType" NOT NULL,
    "sourceVendorBillId" TEXT,
    "sourceSubcontractorBillId" TEXT,
    "status" "TdsTransactionStatus" NOT NULL DEFAULT 'ACTIVE',
    "invoiceNumber" TEXT,
    "invoiceDate" TIMESTAMP(3),
    "invoiceAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tdsSection" TEXT,
    "tdsPercentage" DECIMAL(5,2),
    "tdsDeductedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "actualNetPaymentAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paymentDate" TIMESTAMP(3),
    "financialYear" INTEGER NOT NULL,
    "reconciliationStatus" "TdsReconciliationStatus" NOT NULL DEFAULT 'NOT_RECONCILED',
    "remarks" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tds_payables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tds_import_batches" (
    "id" TEXT NOT NULL,
    "module" "TdsImportModule" NOT NULL,
    "fileName" TEXT NOT NULL,
    "financialYear" INTEGER,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "imported" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "errorReportUrl" TEXT,
    "importedById" TEXT NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tds_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tds_reconciliation_records" (
    "id" TEXT NOT NULL,
    "side" "TdsPartyType" NOT NULL,
    "financialYear" INTEGER NOT NULL,
    "receivableId" TEXT,
    "payableId" TEXT,
    "statementPartyName" TEXT,
    "statementSection" TEXT,
    "statementAmount" DECIMAL(14,2),
    "statementDate" TIMESTAMP(3),
    "matchStatus" "TdsMatchStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "importBatchId" TEXT,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tds_reconciliation_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tds_deposit_register" (
    "id" TEXT NOT NULL,
    "financialYear" INTEGER NOT NULL,
    "quarter" INTEGER NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "challanNumber" TEXT,
    "bsrCode" TEXT,
    "amountDeposited" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "interest" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "lateFees" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "proofUrl" TEXT,
    "remarks" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tds_deposit_register_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tds_receivables_sourceBillingPaymentId_key" ON "tds_receivables"("sourceBillingPaymentId");

-- CreateIndex
CREATE INDEX "tds_receivables_projectId_idx" ON "tds_receivables"("projectId");

-- CreateIndex
CREATE INDEX "tds_receivables_financialYear_idx" ON "tds_receivables"("financialYear");

-- CreateIndex
CREATE INDEX "tds_receivables_status_idx" ON "tds_receivables"("status");

-- CreateIndex
CREATE INDEX "tds_receivables_reconciliationStatus_idx" ON "tds_receivables"("reconciliationStatus");

-- CreateIndex
CREATE INDEX "vendor_bills_projectId_idx" ON "vendor_bills"("projectId");

-- CreateIndex
CREATE INDEX "vendor_bills_vendorId_idx" ON "vendor_bills"("vendorId");

-- CreateIndex
CREATE INDEX "vendor_bills_financialYear_idx" ON "vendor_bills"("financialYear");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_bills_vendorId_invoiceNumber_key" ON "vendor_bills"("vendorId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "vendor_payment_transactions_billId_idx" ON "vendor_payment_transactions"("billId");

-- CreateIndex
CREATE UNIQUE INDEX "tds_payables_sourceVendorBillId_key" ON "tds_payables"("sourceVendorBillId");

-- CreateIndex
CREATE UNIQUE INDEX "tds_payables_sourceSubcontractorBillId_key" ON "tds_payables"("sourceSubcontractorBillId");

-- CreateIndex
CREATE INDEX "tds_payables_projectId_idx" ON "tds_payables"("projectId");

-- CreateIndex
CREATE INDEX "tds_payables_partyType_idx" ON "tds_payables"("partyType");

-- CreateIndex
CREATE INDEX "tds_payables_financialYear_idx" ON "tds_payables"("financialYear");

-- CreateIndex
CREATE INDEX "tds_payables_status_idx" ON "tds_payables"("status");

-- CreateIndex
CREATE INDEX "tds_payables_reconciliationStatus_idx" ON "tds_payables"("reconciliationStatus");

-- CreateIndex
CREATE INDEX "tds_import_batches_module_idx" ON "tds_import_batches"("module");

-- CreateIndex
CREATE INDEX "tds_reconciliation_records_financialYear_idx" ON "tds_reconciliation_records"("financialYear");

-- CreateIndex
CREATE INDEX "tds_reconciliation_records_matchStatus_idx" ON "tds_reconciliation_records"("matchStatus");

-- CreateIndex
CREATE INDEX "tds_deposit_register_financialYear_quarter_idx" ON "tds_deposit_register"("financialYear", "quarter");

-- AddForeignKey
ALTER TABLE "tds_receivables" ADD CONSTRAINT "tds_receivables_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payment_transactions" ADD CONSTRAINT "vendor_payment_transactions_billId_fkey" FOREIGN KEY ("billId") REFERENCES "vendor_bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payment_transactions" ADD CONSTRAINT "vendor_payment_transactions_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "bank_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payment_transactions" ADD CONSTRAINT "vendor_payment_transactions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payment_transactions" ADD CONSTRAINT "vendor_payment_transactions_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tds_payables" ADD CONSTRAINT "tds_payables_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tds_import_batches" ADD CONSTRAINT "tds_import_batches_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tds_reconciliation_records" ADD CONSTRAINT "tds_reconciliation_records_receivableId_fkey" FOREIGN KEY ("receivableId") REFERENCES "tds_receivables"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tds_reconciliation_records" ADD CONSTRAINT "tds_reconciliation_records_payableId_fkey" FOREIGN KEY ("payableId") REFERENCES "tds_payables"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tds_reconciliation_records" ADD CONSTRAINT "tds_reconciliation_records_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tds_deposit_register" ADD CONSTRAINT "tds_deposit_register_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
