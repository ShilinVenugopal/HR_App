import { Request, Response } from 'express';
import { GstSetoffStatus } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, sendSuccess } from '../../utils/apiResponse';
import { parsePagination } from '../../utils/pagination';
import * as svc from './gstSetoff.service';

export const listGstSetoffHandler = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, 'gstYear');
  const filters = {
    registrationId: req.query.registrationId as string | undefined,
    gstMonth: req.query.gstMonth ? Number(req.query.gstMonth) : undefined,
    gstYear: req.query.gstYear ? Number(req.query.gstYear) : undefined,
    status: req.query.status as GstSetoffStatus | undefined,
  };
  const { rows, total } = await svc.listGstSetoffCalculations(pagination, filters);
  return sendSuccess(res, rows, 'GST set-off calculations fetched', 200, buildPaginationMeta(pagination.page, pagination.pageSize, total));
});

export const getGstSetoffHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.getGstSetoffCalculation(req.params.id);
  return sendSuccess(res, record, 'GST set-off calculation fetched');
});

export const listApproversHandler = asyncHandler(async (_req: Request, res: Response) => {
  const approvers = await svc.listApprovers();
  return sendSuccess(res, approvers, 'Eligible approvers fetched');
});

export const calculateGstSetoffHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.calculateGstSetoff(req, req.body.registrationId, req.body.gstMonth, req.body.gstYear, req.meta);
  return sendSuccess(res, record, 'GST set-off calculated');
});

export const updateGstSetoffDraftHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.updateGstSetoffDraft(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, record, 'GST set-off draft updated');
});

export const submitGstSetoffHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.submitGstSetoff(req, req.params.id, req.body.approverId, req.meta);
  return sendSuccess(res, record, 'Submitted for approval');
});

export const approveGstSetoffHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.approveGstSetoff(req, req.params.id, req.body.comments, req.meta);
  return sendSuccess(res, record, 'GST set-off calculation approved');
});

export const returnGstSetoffHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.returnGstSetoff(req, req.params.id, req.body.comments, req.meta);
  return sendSuccess(res, record, 'Returned to submitter');
});

export const lockGstSetoffHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.lockGstSetoff(req, req.params.id, req.meta);
  return sendSuccess(res, record, 'GST period locked');
});

export const reopenGstSetoffHandler = asyncHandler(async (req: Request, res: Response) => {
  const record = await svc.reopenGstSetoff(req, req.params.id, req.body.reason, req.meta);
  return sendSuccess(res, record, 'GST period reopened as a new version');
});
