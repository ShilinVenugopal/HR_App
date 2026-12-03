import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import * as svc from './tdsReports.service';

export const getTdsSummaryReportHandler = asyncHandler(async (req: Request, res: Response) => {
  const report = await svc.getTdsSummaryReport(req, Number(req.query.fyStartYear), {
    projectId: req.query.projectId as string | undefined,
  });
  return sendSuccess(res, report, 'TDS summary report fetched');
});
