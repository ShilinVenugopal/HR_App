import { Request, Response } from 'express';
import { GstPurchaseSourceType, GstSalesSourceType } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import { getGstDashboardSummary } from './gstDashboard.service';

export const getGstDashboardHandler = asyncHandler(async (req: Request, res: Response) => {
  const summary = await getGstDashboardSummary(req, {
    registrationId: req.query.registrationId as string | undefined,
    projectId: req.query.projectId as string | undefined,
    costCodeId: req.query.costCodeId as string | undefined,
    gstMonth: req.query.gstMonth ? Number(req.query.gstMonth) : undefined,
    gstYear: req.query.gstYear ? Number(req.query.gstYear) : undefined,
    salesSourceType: req.query.salesSourceType as GstSalesSourceType | undefined,
    purchaseSourceType: req.query.purchaseSourceType as GstPurchaseSourceType | undefined,
  });
  return sendSuccess(res, summary, 'GST dashboard summary fetched');
});
