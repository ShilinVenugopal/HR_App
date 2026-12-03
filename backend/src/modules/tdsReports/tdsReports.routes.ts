import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { summaryReportQuerySchema } from './tdsReports.validation';
import * as controller from './tdsReports.controller';

const router = Router();
router.use(authenticate);

// Gated by the same TDS_DASHBOARD permission as the live dashboard — this
// report is a consolidated, exportable view of the same TDS figures, not a
// separately-delegable capability (mirrors the GST monthly summary report's
// gating precedent).
router.get('/summary', requirePermission('TDS_DASHBOARD', 'view'), validate(summaryReportQuerySchema), controller.getTdsSummaryReportHandler);

export default router;
