import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  createPaymentTransactionSchema,
  createVendorBillSchema,
  idParamSchema,
  paymentIdParamSchema,
  updatePaymentTransactionSchema,
  updateVendorBillSchema,
} from './vendorPayments.validation';
import * as controller from './vendorPayments.controller';

const router = Router();
router.use(authenticate);

// Fixed segment declared before '/:id' so it's never matched as a bill id.
router.get('/totals', requirePermission('TDS_PAYABLE', 'view'), controller.getBillTotalsHandler);

router.get('/', requirePermission('TDS_PAYABLE', 'view'), controller.listBillsHandler);
router.get('/:id', requirePermission('TDS_PAYABLE', 'view'), validate(idParamSchema), controller.getBillHandler);
router.post('/', requirePermission('TDS_PAYABLE', 'add'), validate(createVendorBillSchema), controller.createBillHandler);
router.put('/:id', requirePermission('TDS_PAYABLE', 'edit'), validate(idParamSchema), validate(updateVendorBillSchema), controller.updateBillHandler);
router.delete('/:id', requirePermission('TDS_PAYABLE', 'delete'), validate(idParamSchema), controller.deleteBillHandler);

router.post('/:id/payments', requirePermission('TDS_PAYABLE', 'edit'), validate(idParamSchema), validate(createPaymentTransactionSchema), controller.addPaymentHandler);
router.patch('/payments/:paymentId', requirePermission('TDS_PAYABLE', 'edit'), validate(paymentIdParamSchema), validate(updatePaymentTransactionSchema), controller.updatePaymentHandler);
router.delete('/payments/:paymentId', requirePermission('TDS_PAYABLE', 'delete'), validate(paymentIdParamSchema), controller.deletePaymentHandler);

export default router;
