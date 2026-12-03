import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  bulkImportSalesSchema,
  createGstSalesSchema,
  idParamSchema,
  syncSalesSchema,
  updateGstSalesReviewSchema,
  updateGstSalesSchema,
} from './gstSales.validation';
import * as controller from './gstSales.controller';

const router = Router();
router.use(authenticate);

router.get('/import-history', requirePermission('GST_SALES', 'view'), controller.listGstSalesImportHistoryHandler);
router.get('/', requirePermission('GST_SALES', 'view'), controller.listGstSalesHandler);
router.get('/:id', requirePermission('GST_SALES', 'view'), validate(idParamSchema), controller.getGstSalesHandler);
router.post('/sync', requirePermission('GST_SALES', 'edit'), validate(syncSalesSchema), controller.syncGstSalesHandler);
router.post('/bulk-import', requirePermission('GST_SALES', 'add'), validate(bulkImportSalesSchema), controller.bulkImportGstSalesHandler);
router.post('/', requirePermission('GST_SALES', 'add'), validate(createGstSalesSchema), controller.createGstSalesHandler);
router.put('/:id', requirePermission('GST_SALES', 'edit'), validate(idParamSchema), validate(updateGstSalesSchema), controller.updateGstSalesHandler);
router.patch(
  '/:id/review',
  requirePermission('GST_SALES', 'edit'),
  validate(idParamSchema),
  validate(updateGstSalesReviewSchema),
  controller.updateGstSalesReviewHandler
);
router.delete('/:id', requirePermission('GST_SALES', 'delete'), validate(idParamSchema), controller.deleteGstSalesHandler);

export default router;
