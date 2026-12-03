import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  bulkImportTdsPayableSchema,
  createTdsPayableSchema,
  idParamSchema,
  updateReconciliationStatusSchema,
  updateTdsPayableReviewSchema,
  updateTdsPayableSchema,
} from './tdsPayable.validation';
import * as controller from './tdsPayable.controller';

const router = Router();
router.use(authenticate);

router.get('/import-history', requirePermission('TDS_PAYABLE', 'view'), controller.listTdsPayableImportHistoryHandler);
router.get('/', requirePermission('TDS_PAYABLE', 'view'), controller.listTdsPayableHandler);
router.get('/:id', requirePermission('TDS_PAYABLE', 'view'), validate(idParamSchema), controller.getTdsPayableHandler);
router.post('/sync', requirePermission('TDS_PAYABLE', 'edit'), controller.syncTdsPayableHandler);
router.post('/bulk-import', requirePermission('TDS_PAYABLE', 'add'), validate(bulkImportTdsPayableSchema), controller.bulkImportTdsPayableHandler);
router.post('/', requirePermission('TDS_PAYABLE', 'add'), validate(createTdsPayableSchema), controller.createTdsPayableHandler);
router.put('/:id', requirePermission('TDS_PAYABLE', 'edit'), validate(idParamSchema), validate(updateTdsPayableSchema), controller.updateTdsPayableHandler);
router.patch(
  '/:id/review',
  requirePermission('TDS_PAYABLE', 'edit'),
  validate(idParamSchema),
  validate(updateTdsPayableReviewSchema),
  controller.updateTdsPayableReviewHandler
);
router.patch(
  '/:id/reconciliation-status',
  requirePermission('TDS_PAYABLE', 'edit'),
  validate(idParamSchema),
  validate(updateReconciliationStatusSchema),
  controller.updateReconciliationStatusHandler
);
router.delete('/:id', requirePermission('TDS_PAYABLE', 'delete'), validate(idParamSchema), controller.deleteTdsPayableHandler);

export default router;
