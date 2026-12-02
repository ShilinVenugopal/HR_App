import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';

const include = {
  registration: { select: { id: true, gstin: true, legalName: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.GstPaymentRegisterInclude;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface GstPaymentFilters {
  registrationId?: string;
  gstReturnMonth?: number;
  gstReturnYear?: number;
}

export async function listGstPayments(pagination: PaginationParams, filters: GstPaymentFilters) {
  const where: Prisma.GstPaymentRegisterWhereInput = {
    ...(filters.registrationId ? { registrationId: filters.registrationId } : {}),
    ...(filters.gstReturnMonth ? { gstReturnMonth: filters.gstReturnMonth } : {}),
    ...(filters.gstReturnYear ? { gstReturnYear: filters.gstReturnYear } : {}),
    ...(pagination.search ? { challanNumber: { contains: pagination.search, mode: 'insensitive' } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.gstPaymentRegister.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [pagination.sortBy ?? 'paymentDate']: pagination.sortOrder },
    }),
    prisma.gstPaymentRegister.count({ where }),
  ]);

  return { rows, total };
}

export async function getGstPayment(id: string) {
  const record = await prisma.gstPaymentRegister.findUnique({ where: { id }, include });
  if (!record) throw ApiError.notFound('GST payment record not found');
  return record;
}

export interface GstPaymentInput {
  registrationId: string;
  gstReturnMonth: number;
  gstReturnYear: number;
  paymentDate: Date;
  challanNumber?: string;
  igstPaid?: number;
  cgstPaid?: number;
  sgstPaid?: number;
  interest?: number;
  lateFees?: number;
  otherAmount?: number;
  proofUrl?: string;
  remarks?: string;
}

export async function createGstPayment(req: Request, input: GstPaymentInput, meta?: RequestMeta) {
  const registration = await prisma.gstRegistration.findUnique({ where: { id: input.registrationId } });
  if (!registration) throw ApiError.notFound('GST registration not found');

  const record = await prisma.gstPaymentRegister.create({
    data: {
      registrationId: input.registrationId,
      gstReturnMonth: input.gstReturnMonth,
      gstReturnYear: input.gstReturnYear,
      paymentDate: input.paymentDate,
      challanNumber: input.challanNumber || null,
      igstPaid: round2(input.igstPaid ?? 0),
      cgstPaid: round2(input.cgstPaid ?? 0),
      sgstPaid: round2(input.sgstPaid ?? 0),
      interest: round2(input.interest ?? 0),
      lateFees: round2(input.lateFees ?? 0),
      otherAmount: round2(input.otherAmount ?? 0),
      proofUrl: input.proofUrl || null,
      remarks: input.remarks || null,
      createdById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'GST_PAYMENTS',
    status: 'SUCCESS',
    meta,
    details: { paymentId: record.id, registrationId: record.registrationId, gstReturnMonth: record.gstReturnMonth, gstReturnYear: record.gstReturnYear },
  });

  return record;
}

export async function updateGstPayment(req: Request, id: string, input: Partial<GstPaymentInput>, meta?: RequestMeta) {
  await getGstPayment(id);

  const record = await prisma.gstPaymentRegister.update({
    where: { id },
    data: {
      gstReturnMonth: input.gstReturnMonth ?? undefined,
      gstReturnYear: input.gstReturnYear ?? undefined,
      paymentDate: input.paymentDate ?? undefined,
      challanNumber: input.challanNumber !== undefined ? input.challanNumber || null : undefined,
      igstPaid: input.igstPaid !== undefined ? round2(input.igstPaid) : undefined,
      cgstPaid: input.cgstPaid !== undefined ? round2(input.cgstPaid) : undefined,
      sgstPaid: input.sgstPaid !== undefined ? round2(input.sgstPaid) : undefined,
      interest: input.interest !== undefined ? round2(input.interest) : undefined,
      lateFees: input.lateFees !== undefined ? round2(input.lateFees) : undefined,
      otherAmount: input.otherAmount !== undefined ? round2(input.otherAmount) : undefined,
      proofUrl: input.proofUrl !== undefined ? input.proofUrl || null : undefined,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_PAYMENTS',
    status: 'SUCCESS',
    meta,
    details: { paymentId: id, changes: input },
  });

  return record;
}

export async function deleteGstPayment(req: Request, id: string, meta?: RequestMeta) {
  const existing = await getGstPayment(id);

  await prisma.gstPaymentRegister.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'GST_PAYMENTS',
    status: 'SUCCESS',
    meta,
    details: { paymentId: id, registrationId: existing.registrationId },
  });
}

/// Cash liability for a return period comes from the CURRENT (isCurrent)
/// GstSetoffCalculation once it has been approved — a DRAFT/SUBMITTED
/// calculation isn't authoritative yet. Paid is summed from every payment
/// row recorded against the same registration/return period; interest/late
/// fees/other are penalties, kept separate from the base tax liability.
export async function getGstPaymentSummary(registrationId: string, gstReturnMonth: number, gstReturnYear: number) {
  const [setoff, payments] = await Promise.all([
    prisma.gstSetoffCalculation.findFirst({
      where: { registrationId, gstMonth: gstReturnMonth, gstYear: gstReturnYear, isCurrent: true, status: { in: ['APPROVED', 'LOCKED'] } },
    }),
    prisma.gstPaymentRegister.findMany({ where: { registrationId, gstReturnMonth, gstReturnYear } }),
  ]);

  const liability = {
    igst: setoff ? Number(setoff.balancePayableIgst) : 0,
    cgst: setoff ? Number(setoff.balancePayableCgst) : 0,
    sgst: setoff ? Number(setoff.balancePayableSgst) : 0,
  };

  const paid = payments.reduce(
    (acc, p) => ({
      igst: round2(acc.igst + Number(p.igstPaid)),
      cgst: round2(acc.cgst + Number(p.cgstPaid)),
      sgst: round2(acc.sgst + Number(p.sgstPaid)),
      interest: round2(acc.interest + Number(p.interest)),
      lateFees: round2(acc.lateFees + Number(p.lateFees)),
      otherAmount: round2(acc.otherAmount + Number(p.otherAmount)),
    }),
    { igst: 0, cgst: 0, sgst: 0, interest: 0, lateFees: 0, otherAmount: 0 }
  );
  const paidTotal = round2(paid.igst + paid.cgst + paid.sgst);

  const outstanding = {
    igst: round2(liability.igst - paid.igst),
    cgst: round2(liability.cgst - paid.cgst),
    sgst: round2(liability.sgst - paid.sgst),
  };
  const outstandingTotal = round2(outstanding.igst + outstanding.cgst + outstanding.sgst);

  return {
    setoffStatus: setoff?.status ?? null,
    liability: { igst: liability.igst, cgst: liability.cgst, sgst: liability.sgst, total: round2(liability.igst + liability.cgst + liability.sgst) },
    paid: { ...paid, total: paidTotal },
    outstanding: { ...outstanding, total: outstandingTotal },
  };
}
