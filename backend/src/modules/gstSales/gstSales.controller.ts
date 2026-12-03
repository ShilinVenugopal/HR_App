import { Request, Response } from 'express';
import { GstSalesSourceType, GstTransactionStatus } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './gstSales.service';

export const listGstSalesHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'invoiceDate');
  const filters = {
    registrationId: req.query.registrationId as string | undefined,
    projectId: req.query.projectId as string | undefined,
    costCodeId: req.query.costCodeId as string | undefined,
    gstMonth: req.query.gstMonth ? Number(req.query.gstMonth) : undefined,
    gstYear: req.query.gstYear ? Number(req.query.gstYear) : undefined,
    sourceType: req.query.sourceType as GstSalesSourceType | undefined,
    status: req.query.status as GstTransactionStatus | undefined,
  };
  const { rows, total } = await svc.listGstSalesTransactions(req, pagination, filters);
  return sendSuccess(res, rows, 'Output GST transactions fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getGstSalesHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.getGstSalesTransaction(req, req.params.id);
  return sendSuccess(res, record, 'Output GST transaction fetched');
});

export const createGstSalesHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.createManualGstSales(req, req.body, req.meta);
  return sendSuccess(res, record, 'Output GST transaction created successfully', 201);
});

export const updateGstSalesHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateGstSalesTransaction(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'Output GST transaction updated successfully');
});

export const updateGstSalesReviewHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateGstSalesReview(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'Output GST transaction updated successfully');
});

export const deleteGstSalesHandler = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteGstSalesTransaction(req, req.params.id, req.meta);
  return sendSuccess(res, null, 'Output GST transaction deleted successfully');
});

export const syncGstSalesHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.syncGstSalesFromBilling(req, req.body.registrationId, req.meta);
  return sendSuccess(res, result, 'Output GST synced from Billing');
});

export const bulkImportGstSalesHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.bulkImportGstSales(req, req.body.registrationId, req.body.fileName, req.body.rows, req.meta);
  return sendSuccess(res, result, 'Output GST bulk import completed', 201);
});

export const listGstSalesImportHistoryHandler = asyncHandler(async (req: Request, res: Response) => {
  const history = await svc.listGstSalesImportHistory(req.query.registrationId as string | undefined);
  return sendSuccess(res, history, 'Import history fetched');
});
