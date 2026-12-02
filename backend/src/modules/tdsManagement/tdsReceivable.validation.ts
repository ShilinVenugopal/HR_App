import { z } from 'zod';
import { TdsReconciliationStatus } from '@prisma/client';

export const createTdsReceivableSchema = z.object({
  body: z.object({
    projectId: z.string().uuid('Project is required'),
    customerName: z.string().trim().min(1, 'Customer Name is required'),
    invoiceNumber: z.string().trim().optional(),
    invoiceDate: z.coerce.date().optional(),
    invoiceAmount: z.coerce.number().nonnegative().default(0),
    paymentReceived: z.coerce.number().nonnegative().default(0),
    tdsSection: z.string().trim().optional(),
    tdsPercentage: z.coerce.number().nonnegative().optional(),
    tdsDeductedAmount: z.coerce.number().nonnegative().default(0),
    paymentDate: z.coerce.date().optional(),
    remarks: z.string().trim().optional(),
  }),
});

export const updateTdsReceivableSchema = z.object({
  body: createTdsReceivableSchema.shape.body
    .omit({ projectId: true })
    .partial()
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

/// The only fields an AUTO_BILLING_PAYMENT-sourced row may have changed
/// directly — the source payment itself is the system of record for the
/// amounts; this just lets the user fill in section/rate/remarks when the
/// original Billing Payment entry didn't capture them.
export const updateTdsReceivableReviewSchema = z.object({
  body: z
    .object({
      tdsSection: z.string().trim().optional(),
      tdsPercentage: z.coerce.number().nonnegative().optional(),
      remarks: z.string().trim().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const updateReconciliationStatusSchema = z.object({
  body: z.object({
    reconciliationStatus: z.nativeEnum(TdsReconciliationStatus),
    remarks: z.string().trim().optional(),
  }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

const bulkTdsReceivableRowSchema = z.object({
  rowNumber: z.coerce.number().int(),
  projectId: z.string().uuid('Project is required'),
  customerName: z.string().trim().min(1, 'Customer Name is required'),
  invoiceNumber: z.string().trim().optional(),
  invoiceDate: z.coerce.date().optional(),
  invoiceAmount: z.coerce.number().nonnegative().default(0),
  paymentReceived: z.coerce.number().nonnegative().default(0),
  tdsSection: z.string().trim().optional(),
  tdsPercentage: z.coerce.number().nonnegative().optional(),
  tdsDeductedAmount: z.coerce.number().nonnegative().default(0),
  paymentDate: z.coerce.date().optional(),
  remarks: z.string().trim().optional(),
});

export const bulkImportTdsReceivableSchema = z.object({
  body: z.object({
    fileName: z.string().trim().min(1),
    rows: z.array(bulkTdsReceivableRowSchema).min(1).max(2000),
  }),
});
