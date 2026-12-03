import { Request, Response } from 'express';
import { GstItcEligibility, GstPurchaseCategory, GstPurchaseSourceType, GstTransactionStatus } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './gstPurchases.service';

export const listGstPurchasesHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'createdAt');
  const filters = {
    registrationId: req.query.registrationId as string | undefined,
    projectId: req.query.projectId as string | undefined,
    costCodeId: req.query.costCodeId as string | undefined,
    gstMonth: req.query.gstMonth ? Number(req.query.gstMonth) : undefined,
    gstYear: req.query.gstYear ? Number(req.query.gstYear) : undefined,
    sourceType: req.query.sourceType as GstPurchaseSourceType | undefined,
    purchaseCategory: req.query.purchaseCategory as GstPurchaseCategory | undefined,
    itcEligibility: req.query.itcEligibility as GstItcEligibility | undefined,
    status: req.query.status as GstTransactionStatus | undefined,
  };
  const { rows, total } = await svc.listGstPurchaseTransactions(req, pagination, filters);
  return sendSuccess(res, rows, 'Input GST transactions fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getGstPurchaseHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.getGstPurchaseTransaction(req, req.params.id);
  return sendSuccess(res, record, 'Input GST transaction fetched');
});

export const createGstPurchaseHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.createManualGstPurchase(req, req.body, req.meta);
  return sendSuccess(res, record, 'Input GST transaction created successfully', 201);
});

export const updateGstPurchaseHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateGstPurchaseTransaction(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'Input GST transaction updated successfully');
});

export const updateGstPurchaseReviewHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateGstPurchaseReview(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'Input GST transaction updated successfully');
});

export const deleteGstPurchaseHandler = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteGstPurchaseTransaction(req, req.params.id, req.meta);
  return sendSuccess(res, null, 'Input GST transaction deleted successfully');
});

export const syncGstPurchasesHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.syncGstPurchases(req, req.body.registrationId, req.meta);
  return sendSuccess(res, result, 'Input GST synced from GRN and Subcontractor Bills');
});

export const bulkImportGstPurchasesHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.bulkImportGstPurchases(req, req.body.registrationId, req.body.fileName, req.body.rows, req.meta);
  return sendSuccess(res, result, 'Input GST bulk import completed', 201);
});

export const listGstPurchaseImportHistoryHandler = asyncHandler(async (req: Request, res: Response) => {
  const history = await svc.listGstPurchaseImportHistory(req.query.registrationId as string | undefined);
  return sendSuccess(res, history, 'Import history fetched');
});
