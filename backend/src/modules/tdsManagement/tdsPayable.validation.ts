import { z } from 'zod';
import { TdsReconciliationStatus } from '@prisma/client';

// Manual/Excel-imported payable rows are always VENDOR or SUBCONTRACTOR —
// CUSTOMER belongs to the receivable side only (TdsReceivable), even though
// the underlying TdsPartyType enum is shared across both tables.
const payablePartyType = z.enum(['VENDOR', 'SUBCONTRACTOR']);

export const createTdsPayableSchema = z.object({
  body: z.object({
    projectId: z.string().uuid('Project is required'),
    partyType: payablePartyType,
    partyName: z.string().trim().min(1, 'Party Name is required'),
    invoiceNumber: z.string().trim().optional(),
    invoiceDate: z.coerce.date().optional(),
    invoiceAmount: z.coerce.number().nonnegative().default(0),
    tdsSection: z.string().trim().optional(),
    tdsPercentage: z.coerce.number().nonnegative().optional(),
    tdsDeductedAmount: z.coerce.number().nonnegative().default(0),
    actualNetPaymentAmount: z.coerce.number().nonnegative().default(0),
    paymentDate: z.coerce.date().optional(),
    remarks: z.string().trim().optional(),
  }),
});

export const updateTdsPayableSchema = z.object({
  body: createTdsPayableSchema.shape.body
    .omit({ projectId: true })
    .partial()
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

/// The only fields an auto-synced row may have changed directly — the
/// source Vendor/Subcontractor Bill is the system of record for the
/// amounts; this just lets the user fill in section/rate/remarks when the
/// source bill didn't capture them.
export const updateTdsPayableReviewSchema = z.object({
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

const bulkTdsPayableRowSchema = z.object({
  rowNumber: z.coerce.number().int(),
  projectId: z.string().uuid('Project is required'),
  partyType: payablePartyType,
  partyName: z.string().trim().min(1, 'Party Name is required'),
  invoiceNumber: z.string().trim().optional(),
  invoiceDate: z.coerce.date().optional(),
  invoiceAmount: z.coerce.number().nonnegative().default(0),
  tdsSection: z.string().trim().optional(),
  tdsPercentage: z.coerce.number().nonnegative().optional(),
  tdsDeductedAmount: z.coerce.number().nonnegative().default(0),
  actualNetPaymentAmount: z.coerce.number().nonnegative().default(0),
  paymentDate: z.coerce.date().optional(),
  remarks: z.string().trim().optional(),
});

export const bulkImportTdsPayableSchema = z.object({
  body: z.object({
    fileName: z.string().trim().min(1),
    rows: z.array(bulkTdsPayableRowSchema).min(1).max(2000),
  }),
});
