import { z } from 'zod';
import { GstItcEligibility, GstMatchStatus } from '@prisma/client';

export const gstr2bRowSchema = z.object({
  supplierGstin: z.string().trim().optional(),
  invoiceNumber: z.string().trim().optional(),
  invoiceDate: z.coerce.date().optional(),
  taxableAmount: z.coerce.number().nonnegative().default(0),
  cgstAmount: z.coerce.number().nonnegative().default(0),
  sgstAmount: z.coerce.number().nonnegative().default(0),
  igstAmount: z.coerce.number().nonnegative().default(0),
});

export const importReconciliationSchema = z.object({
  body: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    gstMonth: z.coerce.number().int().min(1).max(12),
    gstYear: z.coerce.number().int().min(2000).max(2100),
    fileName: z.string().trim().min(1, 'File name is required'),
    rows: z.array(gstr2bRowSchema).min(1, 'The file has no data rows').max(5000, 'At most 5000 rows can be imported at once'),
  }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

export const verifyReconciliationSchema = z.object({
  body: z
    .object({
      matchStatus: z.nativeEnum(GstMatchStatus).optional(),
      itcEligibility: z.nativeEnum(GstItcEligibility).optional(),
      remarks: z.string().trim().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});
