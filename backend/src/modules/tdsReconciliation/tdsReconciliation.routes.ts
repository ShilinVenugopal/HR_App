import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  dashboardQuerySchema,
  idParamSchema,
  importForm26asSchema,
  summaryQuerySchema,
  verifyReconciliationSchema,
} from './tdsReconciliation.validation';
import * as controller from './tdsReconciliation.controller';

const router = Router();
router.use(authenticate);

router.get('/import-history', requirePermission('TDS_RECONCILIATION', 'view'), controller.listTdsReconciliationImportHistoryHandler);
router.get('/dashboard', requirePermission('TDS_RECONCILIATION', 'view'), validate(dashboardQuerySchema), controller.getTdsReconciliationDashboardHandler);
router.get('/summary', requirePermission('TDS_RECONCILIATION', 'view'), validate(summaryQuerySchema), controller.getTdsReconciliationSummaryHandler);
router.get('/', requirePermission('TDS_RECONCILIATION', 'view'), controller.listTdsReconciliationHandler);
router.post('/import', requirePermission('TDS_RECONCILIATION', 'edit'), validate(importForm26asSchema), controller.importForm26asHandler);
router.patch('/:id/verify', requirePermission('TDS_RECONCILIATION', 'edit'), validate(idParamSchema), validate(verifyReconciliationSchema), controller.verifyTdsReconciliationHandler);

export default router;
