import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './tdsDeposits.service';

export const listTdsDepositsHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'paymentDate');
  const filters = {
    financialYear: req.query.financialYear ? Number(req.query.financialYear) : undefined,
    quarter: req.query.quarter ? Number(req.query.quarter) : undefined,
  };
  const { rows, total } = await svc.listTdsDeposits(pagination, filters);
  return sendSuccess(res, rows, 'TDS deposit records fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getTdsDepositHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.getTdsDeposit(req.params.id);
  return sendSuccess(res, record, 'TDS deposit record fetched');
});

export const createTdsDepositHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.createTdsDeposit(req, req.body, req.meta);
  return sendSuccess(res, record, 'TDS deposit recorded successfully', 201);
});

export const updateTdsDepositHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateTdsDeposit(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'TDS deposit record updated successfully');
});

export const deleteTdsDepositHandler = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteTdsDeposit(req, req.params.id, req.meta);
  return sendSuccess(res, null, 'TDS deposit record deleted successfully');
});

export const getTdsDepositSummaryHandler = asyncHandler(async (req: Request, res: Response) => {
  const summary = await svc.getTdsDepositSummary(Number(req.query.financialYear), Number(req.query.quarter));
  return sendSuccess(res, summary, 'TDS deposit summary fetched');
});
