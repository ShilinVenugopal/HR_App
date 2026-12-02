import { z } from 'zod';
import { TdsCalculationMode, VendorPaymentStatus } from '@prisma/client';

export const createVendorBillSchema = z.object({
  body: z.object({
    projectId: z.string().uuid('Project is required'),
    vendorId: z.string().uuid('Vendor is required'),
    invoiceNumber: z.string().trim().min(1, 'Invoice Number is required'),
    invoiceDate: z.coerce.date({ required_error: 'Invoice Date is required', invalid_type_error: 'Invoice Date is required' }),
    invoiceAmount: z.coerce.number().nonnegative('Invoice Amount cannot be negative'),
    tdsSection: z.string().trim().optional(),
    tdsPercentage: z.coerce.number().nonnegative().max(100).optional(),
    tdsAmount: z.coerce.number().nonnegative('TDS Amount cannot be negative').default(0),
    tdsCalculationMode: z.nativeEnum(TdsCalculationMode).default('AUTO'),
    remarks: z.string().trim().optional(),
  }),
});

export const updateVendorBillSchema = z.object({
  body: z
    .object({
      projectId: z.string().uuid().optional(),
      vendorId: z.string().uuid().optional(),
      invoiceNumber: z.string().trim().min(1, 'Invoice Number is required').optional(),
      invoiceDate: z.coerce.date().optional(),
      invoiceAmount: z.coerce.number().nonnegative('Invoice Amount cannot be negative').optional(),
      tdsSection: z.string().trim().optional().nullable(),
      tdsPercentage: z.coerce.number().nonnegative().max(100).optional().nullable(),
      tdsAmount: z.coerce.number().nonnegative('TDS Amount cannot be negative').optional(),
      tdsCalculationMode: z.nativeEnum(TdsCalculationMode).optional(),
      remarks: z.string().trim().optional().nullable(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });
export const paymentIdParamSchema = z.object({ params: z.object({ paymentId: z.string().uuid() }) });

export const createPaymentTransactionSchema = z.object({
  body: z
    .object({
      paymentDate: z.coerce.date({ required_error: 'Payment Date is required', invalid_type_error: 'Payment Date is required' }),
      amountProcessed: z.coerce.number().nonnegative('Amount Processed cannot be negative').default(0),
      tdsAmountDeducted: z.coerce.number().nonnegative('TDS Amount Deducted cannot be negative').default(0),
      paymentReference: z.string().trim().optional(),
      remarks: z.string().trim().optional(),
      status: z.nativeEnum(VendorPaymentStatus).default('PROCESSED'),
      bankAccountId: z.string().uuid().optional(),
    })
    .refine((v) => v.amountProcessed > 0 || v.tdsAmountDeducted > 0, {
      message: 'Enter at least one of Amount Processed or TDS Amount Deducted',
      path: ['amountProcessed'],
    }),
});

export const updatePaymentTransactionSchema = z.object({
  body: z
    .object({
      paymentDate: z.coerce.date().optional(),
      amountProcessed: z.coerce.number().nonnegative('Amount Processed cannot be negative').optional(),
      tdsAmountDeducted: z.coerce.number().nonnegative('TDS Amount Deducted cannot be negative').optional(),
      paymentReference: z.string().trim().optional().nullable(),
      remarks: z.string().trim().optional().nullable(),
      status: z.nativeEnum(VendorPaymentStatus).optional(),
      bankAccountId: z.string().uuid().optional().nullable(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});
