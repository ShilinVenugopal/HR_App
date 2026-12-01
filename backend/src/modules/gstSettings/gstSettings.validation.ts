import { z } from 'zod';
import { GstHeadCategory, GstTaxType } from '@prisma/client';

export const createGstRegistrationSchema = z.object({
  body: z.object({
    gstin: z.string().trim().min(15, 'GSTIN must be 15 characters').max(15, 'GSTIN must be 15 characters'),
    legalName: z.string().trim().min(1, 'Legal Name is required'),
    tradeName: z.string().trim().optional(),
    stateName: z.string().trim().min(1, 'State is required'),
    stateCode: z.string().trim().min(1, 'State Code is required'),
    isDefault: z.coerce.boolean().default(false),
    active: z.coerce.boolean().default(true),
  }),
});

export const updateGstRegistrationSchema = z.object({
  body: z
    .object({
      legalName: z.string().trim().min(1, 'Legal Name is required').optional(),
      tradeName: z.string().trim().optional().nullable(),
      stateName: z.string().trim().min(1, 'State is required').optional(),
      stateCode: z.string().trim().min(1, 'State Code is required').optional(),
      isDefault: z.coerce.boolean().optional(),
      active: z.coerce.boolean().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const createGstHeadSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'Name is required'),
    description: z.string().trim().optional(),
    category: z.nativeEnum(GstHeadCategory),
    taxType: z.nativeEnum(GstTaxType),
  }),
});

export const updateGstHeadSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1, 'Name is required').optional(),
      description: z.string().trim().optional().nullable(),
      category: z.nativeEnum(GstHeadCategory).optional(),
      taxType: z.nativeEnum(GstTaxType).optional(),
    })
    .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' }),
});

export const idParamSchema = z.object({ params: z.object({ id: z.string().uuid() }) });
