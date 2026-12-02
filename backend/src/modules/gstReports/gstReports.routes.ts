import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { monthlySummaryQuerySchema } from './gstReports.validation';
import * as controller from './gstReports.controller';

const router = Router();
router.use(authenticate);

// Gated by the same GST_DASHBOARD permission as the live dashboard — this
// report is a consolidated, exportable view of the same registration-wide
// figures, not a separately-delegable capability (req. §13 groups
// "dashboards/reports" together for the Management/View Only role).
router.get('/monthly-summary', requirePermission('GST_DASHBOARD', 'view'), validate(monthlySummaryQuerySchema), controller.getMonthlyGstSummaryReportHandler);

export default router;
