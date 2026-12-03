import { Request, Response } from 'express';
import { GstMatchStatus } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './gstReconciliation.service';

export const listGstReconciliationHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'createdAt');
  const filters = {
    registrationId: req.query.registrationId as string | undefined,
    gstMonth: req.query.gstMonth ? Number(req.query.gstMonth) : undefined,
    gstYear: req.query.gstYear ? Number(req.query.gstYear) : undefined,
    matchStatus: req.query.matchStatus as GstMatchStatus | undefined,
  };
  const { rows, total } = await svc.listGstReconciliation(pagination, filters);
  return sendSuccess(res, rows, 'GST reconciliation records fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getGstReconciliationSummaryHandler = asyncHandler(async (req: Request, res: Response) => {
  const summary = await svc.getGstReconciliationSummary(
    req.query.registrationId as string,
    Number(req.query.gstMonth),
    Number(req.query.gstYear)
  );
  return sendSuccess(res, summary, 'GST reconciliation summary fetched');
});

export const importGstReconciliationHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.importGstr2bReconciliation(req, req.body, req.meta);
  return sendSuccess(res, result, 'GSTR-2B reconciliation imported successfully', 201);
});

export const verifyGstReconciliationHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.verifyGstReconciliation(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'Reconciliation record verified successfully');
});
