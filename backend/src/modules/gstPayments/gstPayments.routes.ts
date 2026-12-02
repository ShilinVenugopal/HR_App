import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { createGstPaymentSchema, idParamSchema, summaryQuerySchema, updateGstPaymentSchema } from './gstPayments.validation';
import * as controller from './gstPayments.controller';

const router = Router();
router.use(authenticate);

router.get('/summary', requirePermission('GST_PAYMENTS', 'view'), validate(summaryQuerySchema), controller.getGstPaymentSummaryHandler);
router.get('/', requirePermission('GST_PAYMENTS', 'view'), controller.listGstPaymentsHandler);
router.get('/:id', requirePermission('GST_PAYMENTS', 'view'), validate(idParamSchema), controller.getGstPaymentHandler);
router.post('/', requirePermission('GST_PAYMENTS', 'add'), validate(createGstPaymentSchema), controller.createGstPaymentHandler);
router.put('/:id', requirePermission('GST_PAYMENTS', 'edit'), validate(idParamSchema), validate(updateGstPaymentSchema), controller.updateGstPaymentHandler);
router.delete('/:id', requirePermission('GST_PAYMENTS', 'delete'), validate(idParamSchema), controller.deleteGstPaymentHandler);

export default router;
