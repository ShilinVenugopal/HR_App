import { z } from 'zod';
import { EmployeeCostCode } from '@prisma/client';

export const createManualWageEntrySchema = z.object({
  body: z.object({
    projectId: z.string().uuid('Project is required'),
    month: z.coerce.number().int().min(1).max(12),
    year: z.coerce.number().int().min(2000).max(2100),
    costCode: z.nativeEnum(EmployeeCostCode),
    basicSalary: z.coerce.number().nonnegative('Basic Salary cannot be negative'),
    netSalary: z.coerce.number().nonnegative('Net Salary cannot be negative'),
    grossSalary: z.coerce.number().nonnegative('Gross Salary cannot be negative'),
    pt: z.coerce.number().nonnegative('PT cannot be negative').default(0),
    pfEmployee: z.coerce.number().nonnegative('PF (Employee) cannot be negative').default(0),
    pfEmployer: z.coerce.number().nonnegative('PF (Employer) cannot be negative').default(0),
    esicEmployee: z.coerce.number().nonnegative('ESIC (Employee) cannot be negative').default(0),
    esicEmployer: z.coerce.number().nonnegative('ESIC (Employer) cannot be negative').default(0),
  }),
});

/// Project/Month/Year/Cost Code form the uniqueness key — none are
/// editable afterward; correcting the period or cost code means deleting
/// and re-adding, same as every other period-keyed document in this app.
export const updateManualWageEntrySchema = z.object({
  body: z
    .object({
      basicSalary: z.coerce.number().nonnegative('Basic Salary cannot be negative').optional(),
      netSalary: z.coerce.number().nonnegative('Net Salary cannot be negative').optional(),
      grossSalary: z.coerce.number().nonnegative('Gross Salary cannot be negative').optional(),
      pt: z.coerce.number().nonnegative('PT cannot be negative').optional(),
      pfEmployee: z.coerce.number().nonnegative('PF (Employee) cannot be negative').optional(),
      pfEmployer: z.coerce.number().nonnegative('PF (Employer) cannot be negative').optional(),
      esicEmployee: z.coerce.number().nonnegative('ESIC (Employee) cannot be negative').optional(),
      esicEmployer: z.coerce.number().nonnegative('ESIC (Employer) cannot be negative').optional(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });
