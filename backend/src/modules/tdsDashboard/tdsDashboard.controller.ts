import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import { getTdsDashboardSummary } from './tdsDashboard.service';

export const getTdsDashboardHandler = asyncHandler(async (req: Request, res: Response) => {
  const summary = await getTdsDashboardSummary(req, {
    projectId: req.query.projectId as string | undefined,
    financialYear: req.query.financialYear ? Number(req.query.financialYear) : undefined,
  });
  return sendSuccess(res, summary, 'TDS dashboard summary fetched');
});
