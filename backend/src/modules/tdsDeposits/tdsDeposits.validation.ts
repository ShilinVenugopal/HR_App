import { z } from 'zod';

export const createTdsDepositSchema = z.object({
  body: z.object({
    financialYear: z.coerce.number().int().min(2000).max(2100),
    quarter: z.coerce.number().int().min(1).max(4),
    paymentDate: z.coerce.date({ required_error: 'Payment Date is required', invalid_type_error: 'Payment Date is required' }),
    challanNumber: z.string().trim().optional(),
    bsrCode: z.string().trim().optional(),
    amountDeposited: z.coerce.number().nonnegative().default(0),
    interest: z.coerce.number().nonnegative().default(0),
    lateFees: z.coerce.number().nonnegative().default(0),
    proofUrl: z.string().trim().optional(),
    remarks: z.string().trim().optional(),
  }),
});

export const updateTdsDepositSchema = z.object({
  body: createTdsDepositSchema.shape.body
    .partial()
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

export const summaryQuerySchema = z.object({
  query: z.object({
    financialYear: z.coerce.number().int().min(2000).max(2100),
    quarter: z.coerce.number().int().min(1).max(4),
  }),
});
