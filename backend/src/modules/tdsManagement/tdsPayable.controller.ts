import { Request, Response } from 'express';
import { TdsPartyType, TdsReconciliationStatus, TdsSourceType, TdsTransactionStatus } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './tdsPayable.service';

export const listTdsPayableHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'createdAt');
  const filters = {
    projectId: req.query.projectId as string | undefined,
    partyType: req.query.partyType as TdsPartyType | undefined,
    financialYear: req.query.financialYear ? Number(req.query.financialYear) : undefined,
    reconciliationStatus: req.query.reconciliationStatus as TdsReconciliationStatus | undefined,
    sourceType: req.query.sourceType as TdsSourceType | undefined,
    status: req.query.status as TdsTransactionStatus | undefined,
  };
  const { rows, total } = await svc.listTdsPayable(req, pagination, filters);
  return sendSuccess(res, rows, 'TDS Payable records fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getTdsPayableHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.getTdsPayable(req, req.params.id);
  return sendSuccess(res, record, 'TDS Payable record fetched');
});

export const createTdsPayableHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.createManualTdsPayable(req, req.body, req.meta);
  return sendSuccess(res, record, 'TDS Payable record created successfully', 201);
});

export const updateTdsPayableHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateTdsPayable(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'TDS Payable record updated successfully');
});

export const updateTdsPayableReviewHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateTdsPayableReview(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'TDS Payable record updated successfully');
});

export const updateReconciliationStatusHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateTdsPayableReconciliationStatus(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'Reconciliation status updated successfully');
});

export const deleteTdsPayableHandler = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteTdsPayable(req, req.params.id, req.meta);
  return sendSuccess(res, null, 'TDS Payable record deleted successfully');
});

export const syncTdsPayableHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.syncTdsPayable(req, req.meta);
  return sendSuccess(res, result, 'TDS Payable synced from Vendor and Subcontractor Bills');
});

export const bulkImportTdsPayableHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.bulkImportTdsPayable(req, req.body.fileName, req.body.rows, req.meta);
  return sendSuccess(res, result, 'TDS Payable bulk import completed', 201);
});

export const listTdsPayableImportHistoryHandler = asyncHandler(async (_req: Request, res: Response) => {
  const history = await svc.listTdsPayableImportHistory();
  return sendSuccess(res, history, 'Import history fetched');
});
