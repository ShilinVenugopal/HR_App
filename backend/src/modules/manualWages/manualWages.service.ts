import { EmployeeCostCode, Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { assertProjectAccess, projectScopeWhere } from '../../middleware/project.middleware';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';

const includeRelations = {
  project: { select: { id: true, projectName: true, projectNumber: true } },
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
} satisfies Prisma.ManualWageEntryInclude;

export interface ManualWageEntryFilters {
  projectId?: string;
  month?: number;
  year?: number;
  costCode?: EmployeeCostCode;
}

function buildWhere(req: Request, filters: ManualWageEntryFilters): Prisma.ManualWageEntryWhereInput {
  return {
    ...projectScopeWhere(req),
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.month ? { month: filters.month } : {}),
    ...(filters.year ? { year: filters.year } : {}),
    ...(filters.costCode ? { costCode: filters.costCode } : {}),
  };
}

export async function listManualWageEntries(req: Request, pagination: PaginationParams, filters: ManualWageEntryFilters) {
  const where = buildWhere(req, filters);
  const [rows, total] = await Promise.all([
    prisma.manualWageEntry.findMany({
      where,
      include: includeRelations,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.manualWageEntry.count({ where }),
  ]);
  return { rows, total };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/// Cumulative totals across every row matching the current filters, not
/// just the current page (req. #5: "represent only the records currently
/// displayed after applying the selected filters").
export async function getManualWageEntryTotals(req: Request, filters: ManualWageEntryFilters) {
  const where = buildWhere(req, filters);
  const agg = await prisma.manualWageEntry.aggregate({
    where,
    _count: { _all: true },
    _sum: { basicSalary: true, netSalary: true, grossSalary: true, pt: true, pfEmployee: true, pfEmployer: true, esicEmployee: true, esicEmployer: true },
  });
  return {
    totalRecords: agg._count._all,
    totalBasicSalary: round2(Number(agg._sum.basicSalary ?? 0)),
    totalNetSalary: round2(Number(agg._sum.netSalary ?? 0)),
    totalGrossSalary: round2(Number(agg._sum.grossSalary ?? 0)),
    totalPt: round2(Number(agg._sum.pt ?? 0)),
    totalPfEmployee: round2(Number(agg._sum.pfEmployee ?? 0)),
    totalPfEmployer: round2(Number(agg._sum.pfEmployer ?? 0)),
    totalEsicEmployee: round2(Number(agg._sum.esicEmployee ?? 0)),
    totalEsicEmployer: round2(Number(agg._sum.esicEmployer ?? 0)),
  };
}

export interface ManualWageEntryInput {
  projectId: string;
  month: number;
  year: number;
  costCode: EmployeeCostCode;
  basicSalary: number;
  netSalary: number;
  grossSalary: number;
  pt?: number;
  pfEmployee?: number;
  pfEmployer?: number;
  esicEmployee?: number;
  esicEmployer?: number;
}

async function assertNoDuplicate(projectId: string, month: number, year: number, costCode: EmployeeCostCode, excludeId?: string) {
  const duplicate = await prisma.manualWageEntry.findFirst({
    where: { projectId, month, year, costCode, ...(excludeId ? { id: { not: excludeId } } : {}) },
  });
  if (duplicate) {
    throw ApiError.conflict('A manual wages/statutories entry already exists for this Project, Month, Year and Cost Code');
  }
}

export async function createManualWageEntry(req: Request, input: ManualWageEntryInput, meta?: RequestMeta) {
  assertProjectAccess(req, input.projectId);
  await assertNoDuplicate(input.projectId, input.month, input.year, input.costCode);

  const entry = await prisma.manualWageEntry.create({
    data: {
      projectId: input.projectId,
      month: input.month,
      year: input.year,
      costCode: input.costCode,
      basicSalary: input.basicSalary,
      netSalary: input.netSalary,
      grossSalary: input.grossSalary,
      pt: input.pt ?? 0,
      pfEmployee: input.pfEmployee ?? 0,
      pfEmployer: input.pfEmployer ?? 0,
      esicEmployee: input.esicEmployee ?? 0,
      esicEmployer: input.esicEmployer ?? 0,
      createdById: req.user!.sub,
    },
    include: includeRelations,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'WAGES',
    projectId: entry.projectId,
    status: 'SUCCESS',
    meta,
    details: { manualWageEntryId: entry.id, month: entry.month, year: entry.year, costCode: entry.costCode },
  });

  return entry;
}

async function loadAndAuthorize(req: Request, id: string) {
  const entry = await prisma.manualWageEntry.findUnique({ where: { id }, include: includeRelations });
  if (!entry) throw ApiError.notFound('Manual wages/statutories entry not found');
  assertProjectAccess(req, entry.projectId);
  return entry;
}

export type UpdateManualWageEntryInput = Partial<Omit<ManualWageEntryInput, 'projectId' | 'month' | 'year' | 'costCode'>>;

export async function updateManualWageEntry(req: Request, id: string, input: UpdateManualWageEntryInput, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);

  const entry = await prisma.manualWageEntry.update({
    where: { id },
    data: {
      basicSalary: input.basicSalary,
      netSalary: input.netSalary,
      grossSalary: input.grossSalary,
      pt: input.pt,
      pfEmployee: input.pfEmployee,
      pfEmployer: input.pfEmployer,
      esicEmployee: input.esicEmployee,
      esicEmployer: input.esicEmployer,
      updatedById: req.user!.sub,
    },
    include: includeRelations,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'WAGES',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { manualWageEntryId: id, changes: input },
  });

  return entry;
}

export async function deleteManualWageEntry(req: Request, id: string, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);

  await prisma.manualWageEntry.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'WAGES',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { manualWageEntryId: id, month: existing.month, year: existing.year, costCode: existing.costCode },
  });
}
