import { z } from 'zod';

export const summaryReportQuerySchema = z.object({
  query: z.object({
    fyStartYear: z.coerce.number().int().min(2000).max(2100),
    projectId: z.string().uuid().optional(),
  }),
});
