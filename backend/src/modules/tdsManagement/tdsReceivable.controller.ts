import { Request, Response } from 'express';
import { TdsReconciliationStatus, TdsSourceType, TdsTransactionStatus } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './tdsReceivable.service';

export const listTdsReceivableHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'paymentDate');
  const filters = {
    projectId: req.query.projectId as string | undefined,
    financialYear: req.query.financialYear ? Number(req.query.financialYear) : undefined,
    reconciliationStatus: req.query.reconciliationStatus as TdsReconciliationStatus | undefined,
    sourceType: req.query.sourceType as TdsSourceType | undefined,
    status: req.query.status as TdsTransactionStatus | undefined,
  };
  const { rows, total } = await svc.listTdsReceivable(req, pagination, filters);
  return sendSuccess(res, rows, 'TDS Receivable records fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getTdsReceivableHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.getTdsReceivable(req, req.params.id);
  return sendSuccess(res, record, 'TDS Receivable record fetched');
});

export const createTdsReceivableHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.createManualTdsReceivable(req, req.body, req.meta);
  return sendSuccess(res, record, 'TDS Receivable record created successfully', 201);
});

export const updateTdsReceivableHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateTdsReceivable(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'TDS Receivable record updated successfully');
});

export const updateTdsReceivableReviewHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateTdsReceivableReview(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'TDS Receivable record updated successfully');
});

export const updateReconciliationStatusHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateTdsReceivableReconciliationStatus(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'Reconciliation status updated successfully');
});

export const deleteTdsReceivableHandler = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteTdsReceivable(req, req.params.id, req.meta);
  return sendSuccess(res, null, 'TDS Receivable record deleted successfully');
});

export const syncTdsReceivableHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.syncTdsReceivableFromBillingPayments(req, req.meta);
  return sendSuccess(res, result, 'TDS Receivable synced from Sales Payments');
});

export const bulkImportTdsReceivableHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.bulkImportTdsReceivable(req, req.body.fileName, req.body.rows, req.meta);
  return sendSuccess(res, result, 'TDS Receivable bulk import completed', 201);
});

export const listTdsReceivableImportHistoryHandler = asyncHandler(async (_req: Request, res: Response) => {
  const history = await svc.listTdsReceivableImportHistory();
  return sendSuccess(res, history, 'Import history fetched');
});
