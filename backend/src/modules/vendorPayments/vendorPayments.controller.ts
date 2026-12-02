import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './vendorPayments.service';
import { VendorBillFilters, VendorBillPaymentStatus } from './vendorPayments.service';

function parseFilters(req: Request): VendorBillFilters {
  return {
    projectId: req.query.projectId as string | undefined,
    vendorId: req.query.vendorId as string | undefined,
    financialYear: req.query.financialYear ? Number(req.query.financialYear) : undefined,
    invoiceNumber: req.query.invoiceNumber as string | undefined,
    paymentStatus: req.query.paymentStatus as VendorBillPaymentStatus | undefined,
  };
}

export const listBillsHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'createdAt');
  const { rows, total } = await svc.listVendorBills(req, pagination, parseFilters(req));
  return sendSuccess(res, rows, 'Vendor bills fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getBillTotalsHandler = asyncHandler(async (req: Request, res: Response) => {
  const totals = await svc.getVendorBillTotals(req, parseFilters(req));
  return sendSuccess(res, totals, 'Vendor bill totals fetched');
});

export const getBillHandler = asyncHandler(async (req: Request, res: Response) => {
  const bill = await svc.getVendorBill(req, req.params.id);
  return sendSuccess(res, bill, 'Vendor bill fetched');
});

export const createBillHandler = asyncHandler(async (req: Request, res: Response) => {
  const bill = await svc.createVendorBill(req, req.body, req.meta);
  return sendSuccess(res, bill, 'Vendor bill created successfully', 201);
});

export const updateBillHandler = asyncHandler(async (req: Request, res: Response) => {
  const bill = await svc.updateVendorBill(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, bill, 'Vendor bill updated successfully');
});

export const deleteBillHandler = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteVendorBill(req, req.params.id, req.meta);
  return sendSuccess(res, null, 'Vendor bill deleted successfully');
});

export const addPaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  const bill = await svc.addPaymentTransaction(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, bill, 'Payment processing entry recorded successfully', 201);
});

export const updatePaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  const bill = await svc.updatePaymentTransaction(req, req.params.paymentId, req.body, req.meta);
  return sendSuccess(res, bill, 'Payment processing entry updated successfully');
});

export const deletePaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  const bill = await svc.deletePaymentTransaction(req, req.params.paymentId, req.meta);
  return sendSuccess(res, bill, 'Payment processing entry deleted successfully');
});
