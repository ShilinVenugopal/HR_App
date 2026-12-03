import { GstSetoffStatus, Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';
import { createNotification } from '../notifications/notifications.service';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const include = {
  registration: { select: { id: true, gstin: true, legalName: true } },
  createdBy: { select: { id: true, name: true, email: true } },
  submittedBy: { select: { id: true, name: true, email: true } },
  currentApprover: { select: { id: true, name: true, email: true } },
  approvedBy: { select: { id: true, name: true, email: true } },
} satisfies Prisma.GstSetoffCalculationInclude;

/// GST Set-off approval is registration-wide, not project-scoped (unlike
/// PR/PO/GRN) — eligibility is Super Admin or anyone holding GST_SETOFF
/// canApprove, with no project-assignment requirement. Deliberately a
/// standalone helper rather than reusing utils/approvers.ts's
/// listEligibleApprovers, which always requires a projectId.
async function listGstSetoffApprovers() {
  return prisma.user.findMany({
    where: { status: 'ACTIVE', OR: [{ role: 'SUPER_ADMIN' }, { permissions: { some: { module: 'GST_SETOFF', canApprove: true } } }] },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { name: 'asc' },
  });
}

export async function listApprovers() {
  return listGstSetoffApprovers();
}

export interface GstSetoffFilters {
  registrationId?: string;
  gstMonth?: number;
  gstYear?: number;
  status?: GstSetoffStatus;
}

export async function listGstSetoffCalculations(pagination: PaginationParams, filters: GstSetoffFilters) {
  const where: Prisma.GstSetoffCalculationWhereInput = {
    isCurrent: true,
    ...(filters.registrationId ? { registrationId: filters.registrationId } : {}),
    ...(filters.gstMonth ? { gstMonth: filters.gstMonth } : {}),
    ...(filters.gstYear ? { gstYear: filters.gstYear } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.gstSetoffCalculation.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: [{ gstYear: 'desc' }, { gstMonth: 'desc' }],
    }),
    prisma.gstSetoffCalculation.count({ where }),
  ]);

  return { rows, total };
}

export async function getGstSetoffCalculation(id: string) {
  const record = await prisma.gstSetoffCalculation.findUnique({ where: { id }, include });
  if (!record) throw ApiError.notFound('GST set-off calculation not found');
  const approvalHistory = await prisma.gstApproval.findMany({
    where: { documentType: 'GST_SETOFF', documentId: id },
    include: { actedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return { ...record, approvalHistory };
}

/// The Rule 88A utilisation engine. availableItc is the net ITC on hand for
/// the period (opening + current month eligible - reversal + reclaim) per
/// head; output is the period's Output GST liability per head. Returns the
/// full Description x IGST/CGST/SGST working table (matching the GST
/// module's required set-off display verbatim) plus the resulting balance
/// payable and closing ITC per head.
function computeRule88ASetoff(
  output: { cgst: number; sgst: number; igst: number },
  availableItc: { cgst: number; sgst: number; igst: number }
) {
  let igstCredit = availableItc.igst;
  let cgstCredit = availableItc.cgst;
  let sgstCredit = availableItc.sgst;
  let igstLiab = output.igst;
  let cgstLiab = output.cgst;
  let sgstLiab = output.sgst;

  // 1. IGST credit -> IGST liability first.
  const igstToIgst = Math.min(igstCredit, igstLiab);
  igstCredit -= igstToIgst;
  igstLiab -= igstToIgst;

  // 2. Remaining IGST credit -> CGST liability, then SGST liability — must
  //    be exhausted before CGST/SGST credit is touched at all.
  const igstToCgst = Math.min(igstCredit, cgstLiab);
  igstCredit -= igstToCgst;
  cgstLiab -= igstToCgst;
  const igstToSgst = Math.min(igstCredit, sgstLiab);
  igstCredit -= igstToSgst;
  sgstLiab -= igstToSgst;

  // 3. CGST credit -> remaining CGST liability, then remaining IGST liability.
  const cgstToCgst = Math.min(cgstCredit, cgstLiab);
  cgstCredit -= cgstToCgst;
  cgstLiab -= cgstToCgst;
  const cgstToIgst = Math.min(cgstCredit, igstLiab);
  cgstCredit -= cgstToIgst;
  igstLiab -= cgstToIgst;

  // 4. SGST credit -> remaining SGST liability, then remaining IGST liability.
  //    CGST credit is never applied to SGST liability or vice versa.
  const sgstToSgst = Math.min(sgstCredit, sgstLiab);
  sgstCredit -= sgstToSgst;
  sgstLiab -= sgstToSgst;
  const sgstToIgst = Math.min(sgstCredit, igstLiab);
  sgstCredit -= sgstToIgst;
  igstLiab -= sgstToIgst;

  const totalAvailable = { igst: availableItc.igst, cgst: availableItc.cgst, sgst: availableItc.sgst };
  const itcUtilised = {
    igst: round2(igstToIgst + cgstToIgst + sgstToIgst),
    cgst: round2(igstToCgst + cgstToCgst),
    sgst: round2(igstToSgst + sgstToSgst),
  };
  const balancePayable = { igst: round2(igstLiab), cgst: round2(cgstLiab), sgst: round2(sgstLiab) };
  const closingItc = { igst: round2(igstCredit), cgst: round2(cgstCredit), sgst: round2(sgstCredit) };

  const matrix = [
    { description: 'Opening ITC', igst: 0, cgst: 0, sgst: 0 }, // filled in by caller (needs opening separately)
    { description: 'Current Month Eligible ITC', igst: 0, cgst: 0, sgst: 0 }, // filled in by caller
    { description: 'Total Available ITC', igst: round2(totalAvailable.igst), cgst: round2(totalAvailable.cgst), sgst: round2(totalAvailable.sgst) },
    { description: 'Output GST Liability', igst: round2(output.igst), cgst: round2(output.cgst), sgst: round2(output.sgst) },
    { description: 'ITC Utilised', igst: itcUtilised.igst, cgst: itcUtilised.cgst, sgst: itcUtilised.sgst },
    { description: 'Balance Payable in Cash', igst: balancePayable.igst, cgst: balancePayable.cgst, sgst: balancePayable.sgst },
    { description: 'Closing ITC Balance', igst: closingItc.igst, cgst: closingItc.cgst, sgst: closingItc.sgst },
  ];

  return { matrix, itcUtilised, balancePayable, closingItc };
}

function previousPeriod(gstMonth: number, gstYear: number) {
  return gstMonth === 1 ? { gstMonth: 12, gstYear: gstYear - 1 } : { gstMonth: gstMonth - 1, gstYear };
}

/// Opening ITC per head comes from the ITC ledger's prior-period closing
/// balance (written when a calculation is approved) — never recomputed
/// from scratch, so a correction to an old, already-approved period never
/// silently reaches forward into later periods.
async function loadOpeningItc(registrationId: string, gstMonth: number, gstYear: number) {
  const prev = previousPeriod(gstMonth, gstYear);
  const rows = await prisma.gstItcLedger.findMany({ where: { registrationId, gstMonth: prev.gstMonth, gstYear: prev.gstYear } });
  const byHead = Object.fromEntries(rows.map((r) => [r.taxHead, Number(r.closingBalance)]));
  return { cgst: byHead.CGST ?? 0, sgst: byHead.SGST ?? 0, igst: byHead.IGST ?? 0 };
}

async function loadOutputAndCurrentItc(registrationId: string, gstMonth: number, gstYear: number) {
  const [salesAgg, purchaseAgg, ineligibleAgg] = await Promise.all([
    prisma.gstSalesTransaction.aggregate({
      where: { registrationId, gstMonth, gstYear, status: 'ACTIVE' },
      _sum: { cgstAmount: true, sgstAmount: true, igstAmount: true },
    }),
    prisma.gstPurchaseTransaction.aggregate({
      where: { registrationId, gstMonth, gstYear, status: 'ACTIVE', itcEligibility: 'ELIGIBLE' },
      _sum: { cgstAmount: true, sgstAmount: true, igstAmount: true },
    }),
    prisma.gstPurchaseTransaction.aggregate({
      where: { registrationId, gstMonth, gstYear, status: 'ACTIVE', itcEligibility: { in: ['INELIGIBLE', 'PARTIALLY_ELIGIBLE'] } },
      _sum: { totalGstAmount: true },
    }),
  ]);

  return {
    output: {
      cgst: round2(Number(salesAgg._sum.cgstAmount ?? 0)),
      sgst: round2(Number(salesAgg._sum.sgstAmount ?? 0)),
      igst: round2(Number(salesAgg._sum.igstAmount ?? 0)),
    },
    currentItc: {
      cgst: round2(Number(purchaseAgg._sum.cgstAmount ?? 0)),
      sgst: round2(Number(purchaseAgg._sum.sgstAmount ?? 0)),
      igst: round2(Number(purchaseAgg._sum.igstAmount ?? 0)),
    },
    ineligibleItc: round2(Number(ineligibleAgg._sum.totalGstAmount ?? 0)),
  };
}

/// "Calculate"/"Recalculate" — the same endpoint, since recalculating is
/// just re-running this on the existing DRAFT row. Creates a new DRAFT
/// (version 1) the first time a registration/month/year is calculated;
/// after that, always updates the current DRAFT in place. Only a reopened
/// period creates a new version (see reopenGstSetoff).
export async function calculateGstSetoff(req: Request, registrationId: string, gstMonth: number, gstYear: number, meta?: RequestMeta) {
  const registration = await prisma.gstRegistration.findUnique({ where: { id: registrationId } });
  if (!registration) throw ApiError.notFound('GST registration not found');

  const existing = await prisma.gstSetoffCalculation.findFirst({ where: { registrationId, gstMonth, gstYear, isCurrent: true } });
  if (existing && existing.status !== 'DRAFT') {
    throw ApiError.badRequest(`This period's calculation is ${existing.status.toLowerCase()} and cannot be recalculated — reopen it first`);
  }

  const [opening, { output, currentItc, ineligibleItc }] = await Promise.all([
    loadOpeningItc(registrationId, gstMonth, gstYear),
    loadOutputAndCurrentItc(registrationId, gstMonth, gstYear),
  ]);

  const itcReversal = existing ? Number(existing.itcReversal) : 0;
  const itcReclaim = existing ? Number(existing.itcReclaim) : 0;
  // Reversal/reclaim are flat manual adjustments (no per-head split captured
  // anywhere), applied evenly to all three heads' available ITC. A head's
  // available ITC can never go below zero — a reversal larger than one head's
  // own balance must not inflate that head's liability in the Rule 88A netting.
  const availableItc = {
    cgst: Math.max(0, round2(opening.cgst + currentItc.cgst - itcReversal / 3 + itcReclaim / 3)),
    sgst: Math.max(0, round2(opening.sgst + currentItc.sgst - itcReversal / 3 + itcReclaim / 3)),
    igst: Math.max(0, round2(opening.igst + currentItc.igst - itcReversal / 3 + itcReclaim / 3)),
  };

  const { matrix, itcUtilised, balancePayable, closingItc } = computeRule88ASetoff(output, availableItc);
  matrix[0] = { description: 'Opening ITC', igst: opening.igst, cgst: opening.cgst, sgst: opening.sgst };
  matrix[1] = { description: 'Current Month Eligible ITC', igst: currentItc.igst, cgst: currentItc.cgst, sgst: currentItc.sgst };

  const data = {
    outputCgst: output.cgst,
    outputSgst: output.sgst,
    outputIgst: output.igst,
    openingItcCgst: opening.cgst,
    openingItcSgst: opening.sgst,
    openingItcIgst: opening.igst,
    currentItcCgst: currentItc.cgst,
    currentItcSgst: currentItc.sgst,
    currentItcIgst: currentItc.igst,
    ineligibleItc,
    itcReversal,
    itcReclaim,
    setoffMatrix: matrix as unknown as Prisma.InputJsonValue,
    balancePayableCgst: balancePayable.cgst,
    balancePayableSgst: balancePayable.sgst,
    balancePayableIgst: balancePayable.igst,
    closingItcCgst: closingItc.cgst,
    closingItcSgst: closingItc.sgst,
    closingItcIgst: closingItc.igst,
  };

  const record = existing
    ? await prisma.gstSetoffCalculation.update({ where: { id: existing.id }, data, include })
    : await prisma.gstSetoffCalculation.create({
        data: { registrationId, gstMonth, gstYear, version: 1, isCurrent: true, status: 'DRAFT', createdById: req.user!.sub, ...data },
        include,
      });

  await recordAuditLog({
    userId: req.user!.sub,
    action: existing ? 'UPDATE' : 'CREATE',
    module: 'GST_SETOFF',
    status: 'SUCCESS',
    meta,
    details: { setoffId: record.id, registrationId, gstMonth, gstYear, recalculated: Boolean(existing) },
  });

  return record;
}

/// "Save Draft" — adjusts the manual ITC Reversal/Reclaim figures, then
/// immediately recomputes so the displayed numbers never go stale.
export async function updateGstSetoffDraft(req: Request, id: string, input: { itcReversal?: number; itcReclaim?: number }, meta?: RequestMeta) {
  const existing = await prisma.gstSetoffCalculation.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('GST set-off calculation not found');
  if (existing.status !== 'DRAFT') throw ApiError.badRequest(`This period's calculation is ${existing.status.toLowerCase()} and cannot be edited`);

  await prisma.gstSetoffCalculation.update({
    where: { id },
    data: {
      itcReversal: input.itcReversal ?? undefined,
      itcReclaim: input.itcReclaim ?? undefined,
    },
  });

  const recalculated = await calculateGstSetoff(req, existing.registrationId, existing.gstMonth, existing.gstYear, meta);

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_SETOFF',
    status: 'SUCCESS',
    meta,
    details: { setoffId: id, changes: input },
  });

  return recalculated;
}

export async function submitGstSetoff(req: Request, id: string, approverId: string, meta?: RequestMeta) {
  const existing = await prisma.gstSetoffCalculation.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('GST set-off calculation not found');
  if (existing.status !== 'DRAFT') throw ApiError.badRequest(`This period's calculation is ${existing.status.toLowerCase()} and cannot be submitted`);

  const eligible = await listGstSetoffApprovers();
  if (!eligible.some((u) => u.id === approverId)) throw ApiError.badRequest('Selected approver is not eligible for GST Set-off approval');

  const record = await prisma.gstSetoffCalculation.update({
    where: { id },
    data: { status: 'SUBMITTED', submittedById: req.user!.sub, submittedAt: new Date(), currentApproverId: approverId },
    include,
  });

  await prisma.gstApproval.create({ data: { documentType: 'GST_SETOFF', documentId: id, action: 'SUBMIT', actedById: req.user!.sub, comments: null } });

  await createNotification({
    userId: approverId,
    type: 'GST_SETOFF_PENDING',
    title: 'GST Set-off Calculation pending your approval',
    message: `GST Set-off for ${record.registration.gstin} (${record.gstMonth}/${record.gstYear}) is waiting for your approval.`,
  });

  await recordAuditLog({ userId: req.user!.sub, action: 'UPDATE', module: 'GST_SETOFF', status: 'SUCCESS', meta, details: { setoffId: id, submitted: true, approverId } });

  return record;
}

function assertIsCurrentApprover(req: Request, record: { currentApproverId: string | null }) {
  const isSuperAdmin = req.user!.role === 'SUPER_ADMIN';
  if (!isSuperAdmin && record.currentApproverId !== req.user!.sub) {
    throw ApiError.forbidden('Only the assigned approver (or a Super Admin) may act on this GST Set-off calculation');
  }
}

export async function approveGstSetoff(req: Request, id: string, comments: string | undefined, meta?: RequestMeta) {
  const existing = await prisma.gstSetoffCalculation.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('GST set-off calculation not found');
  if (existing.status !== 'SUBMITTED') throw ApiError.badRequest('This GST Set-off calculation is not pending approval');
  assertIsCurrentApprover(req, existing);

  const record = await prisma.$transaction(async (tx) => {
    const updated = await tx.gstSetoffCalculation.update({
      where: { id },
      data: { status: 'APPROVED', approvedById: req.user!.sub, approvedAt: new Date() },
      include,
    });

    // Lock in the ITC ledger for this period so next month's "opening ITC"
    // is anchored to this approved calculation, not recomputed later.
    const heads: Array<{ head: 'CGST' | 'SGST' | 'IGST'; opening: Prisma.Decimal; current: Prisma.Decimal; closing: Prisma.Decimal }> = [
      { head: 'CGST', opening: updated.openingItcCgst, current: updated.currentItcCgst, closing: updated.closingItcCgst },
      { head: 'SGST', opening: updated.openingItcSgst, current: updated.currentItcSgst, closing: updated.closingItcSgst },
      { head: 'IGST', opening: updated.openingItcIgst, current: updated.currentItcIgst, closing: updated.closingItcIgst },
    ];
    for (const h of heads) {
      await tx.gstItcLedger.upsert({
        where: { registrationId_gstMonth_gstYear_taxHead: { registrationId: updated.registrationId, gstMonth: updated.gstMonth, gstYear: updated.gstYear, taxHead: h.head } },
        update: { openingBalance: h.opening, currentMonthEligible: h.current, itcReversal: updated.itcReversal, itcReclaim: updated.itcReclaim, closingBalance: h.closing },
        create: {
          registrationId: updated.registrationId,
          gstMonth: updated.gstMonth,
          gstYear: updated.gstYear,
          taxHead: h.head,
          openingBalance: h.opening,
          currentMonthEligible: h.current,
          itcReversal: updated.itcReversal,
          itcReclaim: updated.itcReclaim,
          closingBalance: h.closing,
        },
      });
    }

    return updated;
  });

  await prisma.gstApproval.create({ data: { documentType: 'GST_SETOFF', documentId: id, action: 'APPROVE', actedById: req.user!.sub, comments: comments || null } });

  if (existing.submittedById) {
    await createNotification({
      userId: existing.submittedById,
      type: 'GST_SETOFF_APPROVED',
      title: 'GST Set-off Calculation approved',
      message: `GST Set-off for ${record.gstMonth}/${record.gstYear} has been approved.`,
    });
  }

  await recordAuditLog({ userId: req.user!.sub, action: 'APPROVE', module: 'GST_SETOFF', status: 'SUCCESS', meta, details: { setoffId: id, comments } });

  return record;
}

export async function returnGstSetoff(req: Request, id: string, comments: string, meta?: RequestMeta) {
  const existing = await prisma.gstSetoffCalculation.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('GST set-off calculation not found');
  if (existing.status !== 'SUBMITTED') throw ApiError.badRequest('This GST Set-off calculation is not pending approval');
  assertIsCurrentApprover(req, existing);

  const record = await prisma.gstSetoffCalculation.update({
    where: { id },
    data: { status: 'DRAFT', currentApproverId: null, submittedAt: null },
    include,
  });

  await prisma.gstApproval.create({ data: { documentType: 'GST_SETOFF', documentId: id, action: 'RETURN', actedById: req.user!.sub, comments } });

  if (existing.submittedById) {
    await createNotification({
      userId: existing.submittedById,
      type: 'GST_SETOFF_RETURNED',
      title: 'GST Set-off Calculation returned',
      message: `GST Set-off for ${record.gstMonth}/${record.gstYear} was returned: ${comments}`,
    });
  }

  await recordAuditLog({ userId: req.user!.sub, action: 'UPDATE', module: 'GST_SETOFF', status: 'SUCCESS', meta, details: { setoffId: id, returned: true, comments } });

  return record;
}

/// Super-Admin-only (req. §13): "Lock and reopen monthly GST periods."
export async function lockGstSetoff(req: Request, id: string, meta?: RequestMeta) {
  const existing = await prisma.gstSetoffCalculation.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('GST set-off calculation not found');
  if (existing.status !== 'APPROVED') throw ApiError.badRequest('Only an Approved GST Set-off calculation can be locked');

  const record = await prisma.gstSetoffCalculation.update({ where: { id }, data: { status: 'LOCKED' }, include });

  await recordAuditLog({ userId: req.user!.sub, action: 'UPDATE', module: 'GST_SETOFF', status: 'SUCCESS', meta, details: { setoffId: id, locked: true } });

  return record;
}

/// Super-Admin-only. Never edits the approved/locked record in place —
/// creates a new version, preserving the old one exactly as it was
/// approved/locked for audit (req. §7D: "Any change after approval must
/// require authorised reopening with a reason and a new calculation
/// version").
export async function reopenGstSetoff(req: Request, id: string, reason: string, meta?: RequestMeta) {
  const existing = await prisma.gstSetoffCalculation.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('GST set-off calculation not found');
  if (existing.status !== 'APPROVED' && existing.status !== 'LOCKED') {
    throw ApiError.badRequest('Only an Approved or Locked GST Set-off calculation can be reopened');
  }

  const newVersion = await prisma.$transaction(async (tx) => {
    await tx.gstSetoffCalculation.update({ where: { id }, data: { isCurrent: false } });
    return tx.gstSetoffCalculation.create({
      data: {
        registrationId: existing.registrationId,
        gstMonth: existing.gstMonth,
        gstYear: existing.gstYear,
        version: existing.version + 1,
        isCurrent: true,
        status: 'DRAFT',
        reopenedFromId: existing.id,
        reopenReason: reason,
        createdById: req.user!.sub,
        // Manual adjustments carry forward; everything else is refreshed
        // by the next Calculate/Recalculate against the live registers.
        itcReversal: existing.itcReversal,
        itcReclaim: existing.itcReclaim,
        outputCgst: existing.outputCgst,
        outputSgst: existing.outputSgst,
        outputIgst: existing.outputIgst,
        openingItcCgst: existing.openingItcCgst,
        openingItcSgst: existing.openingItcSgst,
        openingItcIgst: existing.openingItcIgst,
        currentItcCgst: existing.currentItcCgst,
        currentItcSgst: existing.currentItcSgst,
        currentItcIgst: existing.currentItcIgst,
        ineligibleItc: existing.ineligibleItc,
        setoffMatrix: existing.setoffMatrix ?? undefined,
        balancePayableCgst: existing.balancePayableCgst,
        balancePayableSgst: existing.balancePayableSgst,
        balancePayableIgst: existing.balancePayableIgst,
        closingItcCgst: existing.closingItcCgst,
        closingItcSgst: existing.closingItcSgst,
        closingItcIgst: existing.closingItcIgst,
      },
      include,
    });
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_SETOFF',
    status: 'SUCCESS',
    meta,
    details: { setoffId: id, reopened: true, reason, newVersionId: newVersion.id, newVersion: newVersion.version },
  });

  return newVersion;
}
