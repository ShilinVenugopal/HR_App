import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './gstPayments.service';

export const listGstPaymentsHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'paymentDate');
  const filters = {
    registrationId: req.query.registrationId as string | undefined,
    gstReturnMonth: req.query.gstReturnMonth ? Number(req.query.gstReturnMonth) : undefined,
    gstReturnYear: req.query.gstReturnYear ? Number(req.query.gstReturnYear) : undefined,
  };
  const { rows, total } = await svc.listGstPayments(pagination, filters);
  return sendSuccess(res, rows, 'GST payment records fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getGstPaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.getGstPayment(req.params.id);
  return sendSuccess(res, record, 'GST payment record fetched');
});

export const createGstPaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.createGstPayment(req, req.body, req.meta);
  return sendSuccess(res, record, 'GST payment recorded successfully', 201);
});

export const updateGstPaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateGstPayment(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'GST payment record updated successfully');
});

export const deleteGstPaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteGstPayment(req, req.params.id, req.meta);
  return sendSuccess(res, null, 'GST payment record deleted successfully');
});

export const getGstPaymentSummaryHandler = asyncHandler(async (req: Request, res: Response) => {
  const summary = await svc.getGstPaymentSummary(
    req.query.registrationId as string,
    Number(req.query.gstReturnMonth),
    Number(req.query.gstReturnYear)
  );
  return sendSuccess(res, summary, 'GST payment summary fetched');
});
