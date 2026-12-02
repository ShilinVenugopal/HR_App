import { z } from 'zod';

export const createGstSalesSchema = z.object({
  body: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    projectId: z.string().uuid('Project is required'),
    costCodeId: z.string().uuid().optional(),
    invoiceNumber: z.string().trim().min(1, 'Invoice Number is required'),
    invoiceDate: z.coerce.date({ required_error: 'Invoice Date is required', invalid_type_error: 'Invoice Date is required' }),
    customerName: z.string().trim().optional(),
    customerGstin: z.string().trim().optional(),
    placeOfSupply: z.string().trim().optional(),
    description: z.string().trim().optional(),
    taxableAmount: z.coerce.number().nonnegative(),
    gstRate: z.coerce.number().nonnegative().optional(),
    cgstAmount: z.coerce.number().nonnegative().default(0),
    sgstAmount: z.coerce.number().nonnegative().default(0),
    igstAmount: z.coerce.number().nonnegative().default(0),
    remarks: z.string().trim().optional(),
    supportingDocUrl: z.string().trim().optional(),
  }),
});

export const updateGstSalesSchema = z.object({
  body: createGstSalesSchema.shape.body
    .omit({ registrationId: true, projectId: true })
    .partial()
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

/// The only fields an AUTO_BILLING-sourced row may have changed directly —
/// everything else must be corrected at the source (the Billing item
/// itself), since a sync would otherwise silently overwrite it again.
export const updateGstSalesReviewSchema = z.object({
  body: z
    .object({
      remarks: z.string().trim().optional(),
      supportingDocUrl: z.string().trim().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

export const syncSalesSchema = z.object({ body: z.object({ registrationId: z.string().uuid('GST Registration is required') }) });

const bulkSalesRowSchema = z.object({
  rowNumber: z.coerce.number().int(),
  projectId: z.string().uuid('Project is required'),
  costCodeId: z.string().uuid().optional(),
  invoiceNumber: z.string().trim().min(1, 'Invoice Number is required'),
  invoiceDate: z.coerce.date({ required_error: 'Invoice Date is required', invalid_type_error: 'Invoice Date is required' }),
  customerName: z.string().trim().optional(),
  customerGstin: z.string().trim().optional(),
  placeOfSupply: z.string().trim().optional(),
  description: z.string().trim().optional(),
  taxableAmount: z.coerce.number().nonnegative(),
  gstRate: z.coerce.number().nonnegative().optional(),
  cgstAmount: z.coerce.number().nonnegative().default(0),
  sgstAmount: z.coerce.number().nonnegative().default(0),
  igstAmount: z.coerce.number().nonnegative().default(0),
  remarks: z.string().trim().optional(),
});

export const bulkImportSalesSchema = z.object({
  body: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    fileName: z.string().trim().min(1),
    rows: z.array(bulkSalesRowSchema).min(1).max(2000),
  }),
});
