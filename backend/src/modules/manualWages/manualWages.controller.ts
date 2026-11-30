import { Request, Response } from 'express';
import { EmployeeCostCode } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './manualWages.service';
import { ManualWageEntryFilters } from './manualWages.service';

function parseFilters(req: Request): ManualWageEntryFilters {
  return {
    projectId: req.query.projectId as string | undefined,
    month: req.query.month ? Number(req.query.month) : undefined,
    year: req.query.year ? Number(req.query.year) : undefined,
    costCode: req.query.costCode as EmployeeCostCode | undefined,
  };
}

export const listManualWageEntriesHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req);
  const { rows, total } = await svc.listManualWageEntries(req, pagination, parseFilters(req));
  return sendSuccess(res, rows, 'Manual wages/statutories entries fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getManualWageEntryTotalsHandler = asyncHandler(async (req: Request, res: Response) => {
  const totals = await svc.getManualWageEntryTotals(req, parseFilters(req));
  return sendSuccess(res, totals, 'Totals fetched');
});

export const createManualWageEntryHandler = asyncHandler(async (req: Request, res: Response) => {
  const entry = await svc.createManualWageEntry(req, req.body, req.meta);
  return sendSuccess(res, entry, 'Manual wages/statutories entry saved successfully', 201);
});

export const updateManualWageEntryHandler = asyncHandler(async (req: Request, res: Response) => {
  const entry = await svc.updateManualWageEntry(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, entry, 'Manual wages/statutories entry updated successfully');
});

export const deleteManualWageEntryHandler = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteManualWageEntry(req, req.params.id, req.meta);
  return sendSuccess(res, null, 'Manual wages/statutories entry deleted successfully');
});
