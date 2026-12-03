import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  bulkImportPurchasesSchema,
  createGstPurchaseSchema,
  idParamSchema,
  syncPurchasesSchema,
  updateGstPurchaseReviewSchema,
  updateGstPurchaseSchema,
} from './gstPurchases.validation';
import * as controller from './gstPurchases.controller';

const router = Router();
router.use(authenticate);

router.get('/import-history', requirePermission('GST_PURCHASES', 'view'), controller.listGstPurchaseImportHistoryHandler);
router.get('/', requirePermission('GST_PURCHASES', 'view'), controller.listGstPurchasesHandler);
router.get('/:id', requirePermission('GST_PURCHASES', 'view'), validate(idParamSchema), controller.getGstPurchaseHandler);
router.post('/sync', requirePermission('GST_PURCHASES', 'edit'), validate(syncPurchasesSchema), controller.syncGstPurchasesHandler);
router.post(
  '/bulk-import',
  requirePermission('GST_PURCHASES', 'add'),
  validate(bulkImportPurchasesSchema),
  controller.bulkImportGstPurchasesHandler
);
router.post('/', requirePermission('GST_PURCHASES', 'add'), validate(createGstPurchaseSchema), controller.createGstPurchaseHandler);
router.put(
  '/:id',
  requirePermission('GST_PURCHASES', 'edit'),
  validate(idParamSchema),
  validate(updateGstPurchaseSchema),
  controller.updateGstPurchaseHandler
);
router.patch(
  '/:id/review',
  requirePermission('GST_PURCHASES', 'edit'),
  validate(idParamSchema),
  validate(updateGstPurchaseReviewSchema),
  controller.updateGstPurchaseReviewHandler
);
router.delete('/:id', requirePermission('GST_PURCHASES', 'delete'), validate(idParamSchema), controller.deleteGstPurchaseHandler);

export default router;
