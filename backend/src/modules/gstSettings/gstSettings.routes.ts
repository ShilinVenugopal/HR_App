import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  createGstHeadSchema,
  createGstRegistrationSchema,
  idParamSchema,
  updateGstHeadSchema,
  updateGstRegistrationSchema,
} from './gstSettings.validation';
import * as controller from './gstSettings.controller';

const router = Router();
router.use(authenticate);

// GST Registrations — gated by GST_SETTINGS, delegable by Super Admin to
// specifically authorised users (req. §12/§13), not a hardcoded
// requireSuperAdmin gate.
router.get('/registrations', requirePermission('GST_SETTINGS', 'view'), controller.listGstRegistrationsHandler);
router.get('/registrations/:id', requirePermission('GST_SETTINGS', 'view'), validate(idParamSchema), controller.getGstRegistrationHandler);
router.post('/registrations', requirePermission('GST_SETTINGS', 'add'), validate(createGstRegistrationSchema), controller.createGstRegistrationHandler);
router.put(
  '/registrations/:id',
  requirePermission('GST_SETTINGS', 'edit'),
  validate(idParamSchema),
  validate(updateGstRegistrationSchema),
  controller.updateGstRegistrationHandler
);

// GST Heads — gated by their own GST_HEADS permission (separate from
// GST_SETTINGS), per the explicit "separate permissions for View/Create/
// Edit/Delete GST Heads" requirement.
router.get('/heads', requirePermission('GST_HEADS', 'view'), controller.listGstHeadsHandler);
router.get('/heads/:id', requirePermission('GST_HEADS', 'view'), validate(idParamSchema), controller.getGstHeadHandler);
router.post('/heads', requirePermission('GST_HEADS', 'add'), validate(createGstHeadSchema), controller.createGstHeadHandler);
router.put('/heads/:id', requirePermission('GST_HEADS', 'edit'), validate(idParamSchema), validate(updateGstHeadSchema), controller.updateGstHeadHandler);
// "Delete" is always a soft deactivate — see setGstHeadActive.
router.patch('/heads/:id/deactivate', requirePermission('GST_HEADS', 'delete'), validate(idParamSchema), controller.deactivateGstHeadHandler);
router.patch('/heads/:id/activate', requirePermission('GST_HEADS', 'edit'), validate(idParamSchema), controller.activateGstHeadHandler);

export default router;
