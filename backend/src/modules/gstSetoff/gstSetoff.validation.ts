import { z } from 'zod';

export const calculateGstSetoffSchema = z.object({
  body: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    gstMonth: z.coerce.number().int().min(1).max(12),
    gstYear: z.coerce.number().int().min(2000).max(2100),
  }),
});

export const updateGstSetoffDraftSchema = z.object({
  body: z
    .object({
      itcReversal: z.coerce.number().nonnegative().optional(),
      itcReclaim: z.coerce.number().nonnegative().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

export const submitGstSetoffSchema = z.object({ body: z.object({ approverId: z.string().uuid('An approver must be selected') }) });
export const approveGstSetoffSchema = z.object({ body: z.object({ comments: z.string().trim().optional() }) });
export const returnGstSetoffSchema = z.object({ body: z.object({ comments: z.string().trim().min(1, 'Comments are required') }) });
export const reopenGstSetoffSchema = z.object({ body: z.object({ reason: z.string().trim().min(1, 'A reason is required to reopen a locked period') }) });
