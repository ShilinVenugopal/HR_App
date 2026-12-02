import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission, requireSuperAdmin } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  approveGstSetoffSchema,
  calculateGstSetoffSchema,
  idParamSchema,
  reopenGstSetoffSchema,
  returnGstSetoffSchema,
  submitGstSetoffSchema,
  updateGstSetoffDraftSchema,
} from './gstSetoff.validation';
import * as controller from './gstSetoff.controller';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('GST_SETOFF', 'view'), controller.listGstSetoffHandler);
router.get('/approvers', requirePermission('GST_SETOFF', 'edit'), controller.listApproversHandler);
router.get('/:id', requirePermission('GST_SETOFF', 'view'), validate(idParamSchema), controller.getGstSetoffHandler);

router.post('/calculate', requirePermission('GST_SETOFF', 'edit'), validate(calculateGstSetoffSchema), controller.calculateGstSetoffHandler);
router.put('/:id', requirePermission('GST_SETOFF', 'edit'), validate(idParamSchema), validate(updateGstSetoffDraftSchema), controller.updateGstSetoffDraftHandler);
router.post('/:id/submit', requirePermission('GST_SETOFF', 'edit'), validate(idParamSchema), validate(submitGstSetoffSchema), controller.submitGstSetoffHandler);
router.post(
  '/:id/approve',
  requirePermission('GST_SETOFF', 'approve'),
  validate(idParamSchema),
  validate(approveGstSetoffSchema),
  controller.approveGstSetoffHandler
);
router.post(
  '/:id/return',
  requirePermission('GST_SETOFF', 'approve'),
  validate(idParamSchema),
  validate(returnGstSetoffSchema),
  controller.returnGstSetoffHandler
);
// Locking/reopening a monthly GST period is Super-Admin-only (req. §13).
router.patch('/:id/lock', requireSuperAdmin, validate(idParamSchema), controller.lockGstSetoffHandler);
router.post('/:id/reopen', requireSuperAdmin, validate(idParamSchema), validate(reopenGstSetoffSchema), controller.reopenGstSetoffHandler);

export default router;
