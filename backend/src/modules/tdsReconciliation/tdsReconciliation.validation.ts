import { z } from 'zod';
import { TdsMatchStatus, TdsPartyType } from '@prisma/client';

const form26asRowSchema = z.object({
  partyName: z.string().trim().min(1, 'Party Name is required'),
  section: z.string().trim().optional(),
  amount: z.coerce.number().nonnegative(),
  date: z.coerce.date().optional(),
});

export const importForm26asSchema = z.object({
  body: z.object({
    side: z.nativeEnum(TdsPartyType),
    financialYear: z.coerce.number().int().min(2000).max(2100),
    fileName: z.string().trim().min(1),
    rows: z.array(form26asRowSchema).min(1).max(5000),
  }),
});

export const verifyReconciliationSchema = z.object({
  body: z.object({
    matchStatus: z.nativeEnum(TdsMatchStatus).optional(),
    remarks: z.string().trim().optional(),
  }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

export const summaryQuerySchema = z.object({
  query: z.object({
    side: z.nativeEnum(TdsPartyType),
    financialYear: z.coerce.number().int().min(2000).max(2100),
  }),
});

export const dashboardQuerySchema = z.object({
  query: z.object({
    financialYear: z.coerce.number().int().min(2000).max(2100),
  }),
});
