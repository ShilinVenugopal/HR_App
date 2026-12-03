import { z } from 'zod';

export const monthlySummaryQuerySchema = z.object({
  query: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    fyStartYear: z.coerce.number().int().min(2000).max(2100),
  }),
});
