import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { createTdsDepositSchema, idParamSchema, summaryQuerySchema, updateTdsDepositSchema } from './tdsDeposits.validation';
import * as controller from './tdsDeposits.controller';

const router = Router();
router.use(authenticate);

router.get('/summary', requirePermission('TDS_DEPOSITS', 'view'), validate(summaryQuerySchema), controller.getTdsDepositSummaryHandler);
router.get('/', requirePermission('TDS_DEPOSITS', 'view'), controller.listTdsDepositsHandler);
router.get('/:id', requirePermission('TDS_DEPOSITS', 'view'), validate(idParamSchema), controller.getTdsDepositHandler);
router.post('/', requirePermission('TDS_DEPOSITS', 'add'), validate(createTdsDepositSchema), controller.createTdsDepositHandler);
router.put('/:id', requirePermission('TDS_DEPOSITS', 'edit'), validate(idParamSchema), validate(updateTdsDepositSchema), controller.updateTdsDepositHandler);
router.delete('/:id', requirePermission('TDS_DEPOSITS', 'delete'), validate(idParamSchema), controller.deleteTdsDepositHandler);

export default router;
