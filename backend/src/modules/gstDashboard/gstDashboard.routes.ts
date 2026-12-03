import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { getGstDashboardHandler } from './gstDashboard.controller';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('GST_DASHBOARD', 'view'), getGstDashboardHandler);

export default router;
