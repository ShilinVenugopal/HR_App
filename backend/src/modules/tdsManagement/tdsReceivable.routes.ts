import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  bulkImportTdsReceivableSchema,
  createTdsReceivableSchema,
  idParamSchema,
  updateReconciliationStatusSchema,
  updateTdsReceivableReviewSchema,
  updateTdsReceivableSchema,
} from './tdsReceivable.validation';
import * as controller from './tdsReceivable.controller';

const router = Router();
router.use(authenticate);

router.get('/import-history', requirePermission('TDS_RECEIVABLE', 'view'), controller.listTdsReceivableImportHistoryHandler);
router.get('/', requirePermission('TDS_RECEIVABLE', 'view'), controller.listTdsReceivableHandler);
router.get('/:id', requirePermission('TDS_RECEIVABLE', 'view'), validate(idParamSchema), controller.getTdsReceivableHandler);
router.post('/sync', requirePermission('TDS_RECEIVABLE', 'edit'), controller.syncTdsReceivableHandler);
router.post('/bulk-import', requirePermission('TDS_RECEIVABLE', 'add'), validate(bulkImportTdsReceivableSchema), controller.bulkImportTdsReceivableHandler);
router.post('/', requirePermission('TDS_RECEIVABLE', 'add'), validate(createTdsReceivableSchema), controller.createTdsReceivableHandler);
router.put(
  '/:id',
  requirePermission('TDS_RECEIVABLE', 'edit'),
  validate(idParamSchema),
  validate(updateTdsReceivableSchema),
  controller.updateTdsReceivableHandler
);
router.patch(
  '/:id/review',
  requirePermission('TDS_RECEIVABLE', 'edit'),
  validate(idParamSchema),
  validate(updateTdsReceivableReviewSchema),
  controller.updateTdsReceivableReviewHandler
);
router.patch(
  '/:id/reconciliation-status',
  requirePermission('TDS_RECEIVABLE', 'edit'),
  validate(idParamSchema),
  validate(updateReconciliationStatusSchema),
  controller.updateReconciliationStatusHandler
);
router.delete('/:id', requirePermission('TDS_RECEIVABLE', 'delete'), validate(idParamSchema), controller.deleteTdsReceivableHandler);

export default router;
