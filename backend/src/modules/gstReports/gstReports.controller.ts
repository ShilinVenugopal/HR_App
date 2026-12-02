import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import * as svc from './gstReports.service';

export const getMonthlyGstSummaryReportHandler = asyncHandler(async (req: Request, res: Response) => {
  const report = await svc.getMonthlyGstSummaryReport(req, req.query.registrationId as string, Number(req.query.fyStartYear));
  return sendSuccess(res, report, 'Monthly GST summary report fetched');
});
