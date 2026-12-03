import { Request, Response } from 'express';
import { TdsMatchStatus, TdsPartyType } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './tdsReconciliation.service';

export const listTdsReconciliationHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'createdAt');
  const filters = {
    side: req.query.side as TdsPartyType | undefined,
    financialYear: req.query.financialYear ? Number(req.query.financialYear) : undefined,
    matchStatus: req.query.matchStatus as TdsMatchStatus | undefined,
  };
  const { rows, total } = await svc.listTdsReconciliation(pagination, filters);
  return sendSuccess(res, rows, 'TDS reconciliation records fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getTdsReconciliationSummaryHandler = asyncHandler(async (req: Request, res: Response) => {
  const summary = await svc.getTdsReconciliationSummary(req.query.side as TdsPartyType, Number(req.query.financialYear));
  return sendSuccess(res, summary, 'TDS reconciliation summary fetched');
});

export const getTdsReconciliationDashboardHandler = asyncHandler(async (req: Request, res: Response) => {
  const dashboard = await svc.getTdsReconciliationDashboard(Number(req.query.financialYear));
  return sendSuccess(res, dashboard, 'TDS reconciliation dashboard fetched');
});

export const importForm26asHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.importForm26asReconciliation(req, req.body, req.meta);
  return sendSuccess(res, result, 'Form 26AS/AIS reconciliation completed', 201);
});

export const verifyTdsReconciliationHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.verifyTdsReconciliation(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'Reconciliation record verified successfully');
});

export const listTdsReconciliationImportHistoryHandler = asyncHandler(async (_req: Request, res: Response) => {
  const history = await svc.listTdsReconciliationImportHistory();
  return sendSuccess(res, history, 'Import history fetched');
});
