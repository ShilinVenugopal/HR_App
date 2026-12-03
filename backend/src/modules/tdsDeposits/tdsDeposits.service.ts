import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';

const include = {
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.TdsDepositRegisterInclude;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface TdsDepositFilters {
  financialYear?: number;
  quarter?: number;
}

export async function listTdsDeposits(pagination: PaginationParams, filters: TdsDepositFilters) {
  const where: Prisma.TdsDepositRegisterWhereInput = {
    ...(filters.financialYear ? { financialYear: filters.financialYear } : {}),
    ...(filters.quarter ? { quarter: filters.quarter } : {}),
    ...(pagination.search ? { challanNumber: { contains: pagination.search, mode: 'insensitive' } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.tdsDepositRegister.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [pagination.sortBy ?? 'paymentDate']: pagination.sortOrder },
    }),
    prisma.tdsDepositRegister.count({ where }),
  ]);

  return { rows, total };
}

export async function getTdsDeposit(id: string) {
  const record = await prisma.tdsDepositRegister.findUnique({ where: { id }, include });
  if (!record) throw ApiError.notFound('TDS deposit record not found');
  return record;
}

export interface TdsDepositInput {
  financialYear: number;
  quarter: number;
  paymentDate: Date;
  challanNumber?: string;
  bsrCode?: string;
  amountDeposited?: number;
  interest?: number;
  lateFees?: number;
  proofUrl?: string;
  remarks?: string;
}

export async function createTdsDeposit(req: Request, input: TdsDepositInput, meta?: RequestMeta) {
  const record = await prisma.tdsDepositRegister.create({
    data: {
      financialYear: input.financialYear,
      quarter: input.quarter,
      paymentDate: input.paymentDate,
      challanNumber: input.challanNumber || null,
      bsrCode: input.bsrCode || null,
      amountDeposited: round2(input.amountDeposited ?? 0),
      interest: round2(input.interest ?? 0),
      lateFees: round2(input.lateFees ?? 0),
      proofUrl: input.proofUrl || null,
      remarks: input.remarks || null,
      createdById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'TDS_DEPOSITS',
    status: 'SUCCESS',
    meta,
    details: { depositId: record.id, financialYear: record.financialYear, quarter: record.quarter, amountDeposited: Number(record.amountDeposited) },
  });

  return record;
}

export async function updateTdsDeposit(req: Request, id: string, input: Partial<TdsDepositInput>, meta?: RequestMeta) {
  await getTdsDeposit(id);

  const record = await prisma.tdsDepositRegister.update({
    where: { id },
    data: {
      financialYear: input.financialYear ?? undefined,
      quarter: input.quarter ?? undefined,
      paymentDate: input.paymentDate ?? undefined,
      challanNumber: input.challanNumber !== undefined ? input.challanNumber || null : undefined,
      bsrCode: input.bsrCode !== undefined ? input.bsrCode || null : undefined,
      amountDeposited: input.amountDeposited !== undefined ? round2(input.amountDeposited) : undefined,
      interest: input.interest !== undefined ? round2(input.interest) : undefined,
      lateFees: input.lateFees !== undefined ? round2(input.lateFees) : undefined,
      proofUrl: input.proofUrl !== undefined ? input.proofUrl || null : undefined,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'TDS_DEPOSITS',
    status: 'SUCCESS',
    meta,
    details: { depositId: id, changes: input },
  });

  return record;
}

export async function deleteTdsDeposit(req: Request, id: string, meta?: RequestMeta) {
  const existing = await getTdsDeposit(id);

  await prisma.tdsDepositRegister.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'TDS_DEPOSITS',
    status: 'SUCCESS',
    meta,
    details: { depositId: id, financialYear: existing.financialYear, quarter: existing.quarter },
  });
}

/// Indian TDS quarters: Q1 Apr-Jun, Q2 Jul-Sep, Q3 Oct-Dec, Q4 Jan-Mar (of
/// financialYear + 1) — the statutory filing/deposit cadence, distinct from
/// GST's monthly return cycle.
function quarterDateRange(financialYear: number, quarter: number): { start: Date; end: Date } {
  const startMonthByQuarter: Record<number, number> = { 1: 3, 2: 6, 3: 9, 4: 0 };
  const startMonth = startMonthByQuarter[quarter];
  const startYear = quarter === 4 ? financialYear + 1 : financialYear;
  const start = new Date(Date.UTC(startYear, startMonth, 1));
  const end = new Date(Date.UTC(startYear, startMonth + 3, 1));
  return { start, end };
}

/// Liability for a quarter = every TDS Payable (Vendor + Subcontractor)
/// invoice dated within that quarter, same read-only-aggregate shape as
/// GST's getGstPaymentSummary — deposited is summed from this register,
/// outstanding is the difference.
export async function getTdsDepositSummary(financialYear: number, quarter: number) {
  const { start, end } = quarterDateRange(financialYear, quarter);

  const [liabilityAgg, deposits] = await Promise.all([
    prisma.tdsPayable.aggregate({
      where: { status: 'ACTIVE', invoiceDate: { gte: start, lt: end } },
      _sum: { tdsDeductedAmount: true },
    }),
    prisma.tdsDepositRegister.findMany({ where: { financialYear, quarter } }),
  ]);

  const liability = round2(Number(liabilityAgg._sum.tdsDeductedAmount ?? 0));
  const deposited = round2(deposits.reduce((sum, d) => sum + Number(d.amountDeposited), 0));
  const interest = round2(deposits.reduce((sum, d) => sum + Number(d.interest), 0));
  const lateFees = round2(deposits.reduce((sum, d) => sum + Number(d.lateFees), 0));
  const outstanding = round2(liability - deposited);

  return { financialYear, quarter, liability, deposited, interest, lateFees, outstanding };
}
