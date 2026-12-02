import { z } from 'zod';

export const createGstPaymentSchema = z.object({
  body: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    gstReturnMonth: z.coerce.number().int().min(1).max(12),
    gstReturnYear: z.coerce.number().int().min(2000).max(2100),
    paymentDate: z.coerce.date({ required_error: 'Payment Date is required', invalid_type_error: 'Payment Date is required' }),
    challanNumber: z.string().trim().optional(),
    igstPaid: z.coerce.number().nonnegative().default(0),
    cgstPaid: z.coerce.number().nonnegative().default(0),
    sgstPaid: z.coerce.number().nonnegative().default(0),
    interest: z.coerce.number().nonnegative().default(0),
    lateFees: z.coerce.number().nonnegative().default(0),
    otherAmount: z.coerce.number().nonnegative().default(0),
    proofUrl: z.string().trim().optional(),
    remarks: z.string().trim().optional(),
  }),
});

export const updateGstPaymentSchema = z.object({
  body: createGstPaymentSchema.shape.body
    .omit({ registrationId: true })
    .partial()
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

export const summaryQuerySchema = z.object({
  query: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    gstReturnMonth: z.coerce.number().int().min(1).max(12),
    gstReturnYear: z.coerce.number().int().min(2000).max(2100),
  }),
});
