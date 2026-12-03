import { z } from 'zod';
import { GstItcEligibility, GstPurchaseCategory } from '@prisma/client';

export const createGstPurchaseSchema = z.object({
  body: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    projectId: z.string().uuid('Project is required'),
    costCodeId: z.string().uuid().optional(),
    purchaseCategory: z.nativeEnum(GstPurchaseCategory),
    supplierName: z.string().trim().min(1, 'Supplier/Subcontractor Name is required'),
    supplierGstin: z.string().trim().optional(),
    supplierInvoiceNumber: z.string().trim().optional(),
    supplierInvoiceDate: z.coerce.date().optional(),
    description: z.string().trim().optional(),
    taxableAmount: z.coerce.number().nonnegative(),
    gstRate: z.coerce.number().nonnegative().optional(),
    cgstAmount: z.coerce.number().nonnegative().default(0),
    sgstAmount: z.coerce.number().nonnegative().default(0),
    igstAmount: z.coerce.number().nonnegative().default(0),
    tdsAmount: z.coerce.number().nonnegative().optional(),
    itcEligibility: z.nativeEnum(GstItcEligibility).default('PENDING_VERIFICATION'),
    rcmApplicable: z.coerce.boolean().default(false),
    remarks: z.string().trim().optional(),
    supportingDocUrl: z.string().trim().optional(),
  }),
});

export const updateGstPurchaseSchema = z.object({
  body: createGstPurchaseSchema.shape.body
    .omit({ registrationId: true, projectId: true })
    .partial()
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

/// The only fields an auto-synced row (AUTO_GRN / AUTO_SUBCONTRACTOR) may
/// have changed directly — everything else must be corrected at the source.
export const updateGstPurchaseReviewSchema = z.object({
  body: z
    .object({
      itcEligibility: z.nativeEnum(GstItcEligibility).optional(),
      rcmApplicable: z.coerce.boolean().optional(),
      remarks: z.string().trim().optional(),
      supportingDocUrl: z.string().trim().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

export const syncPurchasesSchema = z.object({ body: z.object({ registrationId: z.string().uuid('GST Registration is required') }) });

const bulkPurchaseRowSchema = z.object({
  rowNumber: z.coerce.number().int(),
  projectId: z.string().uuid('Project is required'),
  costCodeId: z.string().uuid().optional(),
  purchaseCategory: z.nativeEnum(GstPurchaseCategory),
  supplierName: z.string().trim().min(1, 'Supplier Name is required'),
  supplierGstin: z.string().trim().optional(),
  supplierInvoiceNumber: z.string().trim().optional(),
  supplierInvoiceDate: z.coerce.date().optional(),
  description: z.string().trim().optional(),
  taxableAmount: z.coerce.number().nonnegative(),
  cgstAmount: z.coerce.number().nonnegative().default(0),
  sgstAmount: z.coerce.number().nonnegative().default(0),
  igstAmount: z.coerce.number().nonnegative().default(0),
  itcEligibility: z.nativeEnum(GstItcEligibility).default('PENDING_VERIFICATION'),
  rcmApplicable: z.coerce.boolean().default(false),
  remarks: z.string().trim().optional(),
});

export const bulkImportPurchasesSchema = z.object({
  body: z.object({
    registrationId: z.string().uuid('GST Registration is required'),
    fileName: z.string().trim().min(1),
    rows: z.array(bulkPurchaseRowSchema).min(1).max(2000),
  }),
});
