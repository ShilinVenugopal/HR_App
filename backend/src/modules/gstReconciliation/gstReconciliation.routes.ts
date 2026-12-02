import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { idParamSchema, importReconciliationSchema, verifyReconciliationSchema } from './gstReconciliation.validation';
import * as controller from './gstReconciliation.controller';

const router = Router();
router.use(authenticate);

router.get('/summary', requirePermission('GST_RECONCILIATION', 'view'), controller.getGstReconciliationSummaryHandler);
router.get('/', requirePermission('GST_RECONCILIATION', 'view'), controller.listGstReconciliationHandler);
router.post('/import', requirePermission('GST_RECONCILIATION', 'edit'), validate(importReconciliationSchema), controller.importGstReconciliationHandler);
router.patch(
  '/:id/verify',
  requirePermission('GST_RECONCILIATION', 'edit'),
  validate(idParamSchema),
  validate(verifyReconciliationSchema),
  controller.verifyGstReconciliationHandler
);

export default router;
