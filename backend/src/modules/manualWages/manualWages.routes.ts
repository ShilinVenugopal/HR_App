import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import { createManualWageEntrySchema, idParamSchema, updateManualWageEntrySchema } from './manualWages.validation';
import * as controller from './manualWages.controller';

const router = Router();
router.use(authenticate);

// Declared before '/:id' so it's never matched as an entry id.
router.get('/totals', requirePermission('WAGES', 'view'), controller.getManualWageEntryTotalsHandler);

router.get('/', requirePermission('WAGES', 'view'), controller.listManualWageEntriesHandler);
router.post('/', requirePermission('WAGES', 'add'), validate(createManualWageEntrySchema), controller.createManualWageEntryHandler);
router.put(
  '/:id',
  requirePermission('WAGES', 'edit'),
  validate(idParamSchema),
  validate(updateManualWageEntrySchema),
  controller.updateManualWageEntryHandler
);
router.delete('/:id', requirePermission('WAGES', 'delete'), validate(idParamSchema), controller.deleteManualWageEntryHandler);

export default router;
