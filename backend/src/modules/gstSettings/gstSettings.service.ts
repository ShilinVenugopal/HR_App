import { GstHeadCategory, GstTaxType, Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';

const registrationInclude = {
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.GstRegistrationInclude;

export async function listGstRegistrations(activeOnly?: boolean) {
  return prisma.gstRegistration.findMany({
    where: activeOnly ? { active: true } : {},
    include: registrationInclude,
    orderBy: [{ isDefault: 'desc' }, { legalName: 'asc' }],
  });
}

export async function getGstRegistration(id: string) {
  const reg = await prisma.gstRegistration.findUnique({ where: { id }, include: registrationInclude });
  if (!reg) throw ApiError.notFound('GST registration not found');
  return reg;
}

export interface GstRegistrationInput {
  gstin: string;
  legalName: string;
  tradeName?: string;
  stateName: string;
  stateCode: string;
  isDefault?: boolean;
  active?: boolean;
}

/// At most one registration is ever the default — setting isDefault on one
/// clears it from every other row, in the same transaction.
async function clearOtherDefaults(tx: Prisma.TransactionClient, exceptId?: string) {
  await tx.gstRegistration.updateMany({ where: exceptId ? { id: { not: exceptId } } : {}, data: { isDefault: false } });
}

export async function createGstRegistration(req: Request, input: GstRegistrationInput, meta?: RequestMeta) {
  const duplicate = await prisma.gstRegistration.findUnique({ where: { gstin: input.gstin } });
  if (duplicate) throw ApiError.conflict('A GST registration with this GSTIN already exists');

  const registration = await prisma.$transaction(async (tx) => {
    const created = await tx.gstRegistration.create({
      data: {
        gstin: input.gstin,
        legalName: input.legalName,
        tradeName: input.tradeName || null,
        stateName: input.stateName,
        stateCode: input.stateCode,
        isDefault: input.isDefault ?? false,
        active: input.active ?? true,
        createdById: req.user!.sub,
      },
      include: registrationInclude,
    });
    if (created.isDefault) await clearOtherDefaults(tx, created.id);
    return created;
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'GST_SETTINGS',
    status: 'SUCCESS',
    meta,
    details: { registrationId: registration.id, gstin: registration.gstin },
  });

  return registration;
}

export async function updateGstRegistration(req: Request, id: string, input: Partial<GstRegistrationInput>, meta?: RequestMeta) {
  const existing = await getGstRegistration(id);

  const registration = await prisma.$transaction(async (tx) => {
    const updated = await tx.gstRegistration.update({
      where: { id },
      data: {
        legalName: input.legalName ?? undefined,
        tradeName: input.tradeName !== undefined ? input.tradeName || null : undefined,
        stateName: input.stateName ?? undefined,
        stateCode: input.stateCode ?? undefined,
        isDefault: input.isDefault ?? undefined,
        active: input.active ?? undefined,
      },
      include: registrationInclude,
    });
    if (input.isDefault) await clearOtherDefaults(tx, id);
    return updated;
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_SETTINGS',
    status: 'SUCCESS',
    meta,
    details: { registrationId: id, changes: input, previousActive: existing.active },
  });

  return registration;
}

// ─────────────────────────────────────────────────────────────────────────
// GST HEADS — delegable to specifically authorised users via the GST_HEADS
// permission (view/add/edit/delete), Super Admin always bypasses.
// ─────────────────────────────────────────────────────────────────────────

const headInclude = {
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
} satisfies Prisma.GstHeadInclude;

export async function listGstHeads(filters: { category?: GstHeadCategory; activeOnly?: boolean }) {
  return prisma.gstHead.findMany({
    where: {
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.activeOnly ? { active: true } : {}),
    },
    include: headInclude,
    orderBy: [{ active: 'desc' }, { name: 'asc' }],
  });
}

export async function getGstHead(id: string) {
  const head = await prisma.gstHead.findUnique({ where: { id }, include: headInclude });
  if (!head) throw ApiError.notFound('GST head not found');
  return head;
}

export interface GstHeadInput {
  name: string;
  description?: string;
  category: GstHeadCategory;
  taxType: GstTaxType;
}

export async function createGstHead(req: Request, input: GstHeadInput, meta?: RequestMeta) {
  const duplicate = await prisma.gstHead.findUnique({ where: { name_category: { name: input.name, category: input.category } } });
  if (duplicate) throw ApiError.conflict('A GST head with this name already exists for this category');

  const head = await prisma.gstHead.create({
    data: {
      name: input.name,
      description: input.description || null,
      category: input.category,
      taxType: input.taxType,
      createdById: req.user!.sub,
    },
    include: headInclude,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'GST_HEADS',
    status: 'SUCCESS',
    meta,
    details: { headId: head.id, name: head.name, category: head.category },
  });

  return head;
}

export async function updateGstHead(req: Request, id: string, input: Partial<GstHeadInput>, meta?: RequestMeta) {
  await getGstHead(id);

  const head = await prisma.gstHead.update({
    where: { id },
    data: {
      name: input.name ?? undefined,
      description: input.description !== undefined ? input.description || null : undefined,
      category: input.category ?? undefined,
      taxType: input.taxType ?? undefined,
      updatedById: req.user!.sub,
    },
    include: headInclude,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_HEADS',
    status: 'SUCCESS',
    meta,
    details: { headId: id, changes: input },
  });

  return head;
}

/// Never a hard delete — a GST head already referenced by a transaction
/// must keep its historical reports intact (req: GST module §12). "Delete"
/// in the UI always means deactivate; there is no destructive path here.
export async function setGstHeadActive(req: Request, id: string, active: boolean, meta?: RequestMeta) {
  await getGstHead(id);

  const head = await prisma.gstHead.update({
    where: { id },
    data: { active, updatedById: req.user!.sub },
    include: headInclude,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: active ? 'UPDATE' : 'DELETE',
    module: 'GST_HEADS',
    status: 'SUCCESS',
    meta,
    details: { headId: id, active },
  });

  return head;
}
