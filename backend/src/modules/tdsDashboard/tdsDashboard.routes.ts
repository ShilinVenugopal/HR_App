import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requirePermission } from '../../middleware/permission.middleware';
import { getTdsDashboardHandler } from './tdsDashboard.controller';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('TDS_DASHBOARD', 'view'), getTdsDashboardHandler);

export default router;
