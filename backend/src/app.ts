import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import path from 'path';
import { env } from './config/env';
import { apiRateLimiter } from './middleware/rateLimit.middleware';
import { auditUnauthorizedResponses } from './middleware/audit.middleware';
import { notFoundHandler, globalErrorHandler } from './middleware/error.middleware';
import { UPLOAD_ROOT } from './utils/upload';

import authRoutes from './modules/auth/auth.routes';
import usersRoutes from './modules/users/users.routes';
import projectsRoutes from './modules/projects/projects.routes';
import { departmentsRouter, designationsRouter, ticketCategoriesRouter } from './modules/masters/masters.routes';
import costCodesRoutes from './modules/costCodes/costCodes.routes';
import employeesRoutes from './modules/employees/employees.routes';
import inventoryRoutes from './modules/inventory/inventory.routes';
import purchaseRequisitionRoutes from './modules/purchaseRequisition/purchaseRequisition.routes';
import vendorsRoutes from './modules/vendors/vendors.routes';
import purchaseOrderRoutes from './modules/purchaseOrder/purchaseOrder.routes';
import poTermsRoutes from './modules/poTerms/poTerms.routes';
import grnRoutes from './modules/grn/grn.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';
import billingStatusRoutes from './modules/billingStatus/billingStatus.routes';
import siteAccountsRoutes from './modules/siteAccounts/siteAccounts.routes';
import expensesRoutes from './modules/expenses/expenses.routes';
import recruitmentRoutes from './modules/recruitment/recruitment.routes';
import attendanceRoutes from './modules/attendance/attendance.routes';
import projectUnitsRoutes from './modules/projectUnits/projectUnits.routes';
import wagesRoutes from './modules/wages/wages.routes';
import manualWagesRoutes from './modules/manualWages/manualWages.routes';
import projectWagesRoutes from './modules/projectWages/projectWages.routes';
import complianceRoutes from './modules/compliance/compliance.routes';
import advancesRoutes from './modules/advances/advances.routes';
import reportsRoutes from './modules/reports/reports.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import procurementDashboardRoutes from './modules/procurementDashboard/procurementDashboard.routes';
import auditLogRoutes from './modules/auditLogs/auditLog.routes';
import uploadRoutes from './modules/uploads/upload.routes';
import communicationRoutes from './modules/communication/communication.routes';
import communicationPublicRoutes from './modules/communication/communicationPublic.routes';
import ticketsRoutes from './modules/tickets/tickets.routes';
import assetsRoutes from './modules/assets/assets.routes';
import subcontractorsRoutes from './modules/subcontractors/subcontractors.routes';
import subcontractorPaymentsRoutes from './modules/subcontractorPayments/subcontractorPayments.routes';
import bankAccountsRoutes from './modules/bankAccounts/bankAccounts.routes';
import gstSettingsRoutes from './modules/gstSettings/gstSettings.routes';
import gstSalesRoutes from './modules/gstSales/gstSales.routes';
import gstPurchasesRoutes from './modules/gstPurchases/gstPurchases.routes';
import gstDashboardRoutes from './modules/gstDashboard/gstDashboard.routes';
import gstSetoffRoutes from './modules/gstSetoff/gstSetoff.routes';
import gstPaymentsRoutes from './modules/gstPayments/gstPayments.routes';
import gstReconciliationRoutes from './modules/gstReconciliation/gstReconciliation.routes';
import gstReportsRoutes from './modules/gstReports/gstReports.routes';
import tdsReceivableRoutes from './modules/tdsManagement/tdsReceivable.routes';
import tdsPayableRoutes from './modules/tdsManagement/tdsPayable.routes';
import tdsDashboardRoutes from './modules/tdsDashboard/tdsDashboard.routes';
import tdsDepositsRoutes from './modules/tdsDeposits/tdsDeposits.routes';
import tdsReconciliationRoutes from './modules/tdsReconciliation/tdsReconciliation.routes';
import tdsReportsRoutes from './modules/tdsReports/tdsReports.routes';
import vendorPaymentsRoutes from './modules/vendorPayments/vendorPayments.routes';
import bankTransactionsRoutes from './modules/bankTransactions/bankTransactions.routes';
import bankReconciliationRoutes from './modules/bankReconciliation/bankReconciliation.routes';

const app = express();

app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigin,
    credentials: true,
  })
);
app.use(compression());
// 10mb covers bulk-import payloads (up to 2000 candidate rows as JSON).
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(env.isProduction ? 'combined' : 'dev'));
app.use(auditUnauthorizedResponses);
app.use(apiRateLimiter);

app.use('/uploads', express.static(UPLOAD_ROOT));

app.get('/health', (_req, res) => res.json({ success: true, message: 'HR App API is healthy' }));

const api = express.Router();
api.use('/auth', authRoutes);
api.use('/users', usersRoutes);
api.use('/projects', projectsRoutes);
api.use('/departments', departmentsRouter);
api.use('/designations', designationsRouter);
api.use('/ticket-categories', ticketCategoriesRouter);
api.use('/cost-codes', costCodesRoutes);
api.use('/employees', employeesRoutes);
api.use('/inventory', inventoryRoutes);
api.use('/purchase-requisitions', purchaseRequisitionRoutes);
api.use('/vendors', vendorsRoutes);
api.use('/purchase-orders', purchaseOrderRoutes);
api.use('/po-terms', poTermsRoutes);
api.use('/grns', grnRoutes);
api.use('/notifications', notificationsRoutes);
api.use('/billing-status', billingStatusRoutes);
api.use('/site-accounts', siteAccountsRoutes);
api.use('/expenses', expensesRoutes);
api.use('/recruitment', recruitmentRoutes);
api.use('/attendance', attendanceRoutes);
api.use('/project-units', projectUnitsRoutes);
api.use('/wages', wagesRoutes);
api.use('/manual-wages', manualWagesRoutes);
api.use('/project-wages', projectWagesRoutes);
api.use('/compliance', complianceRoutes);
api.use('/advances', advancesRoutes);
api.use('/reports', reportsRoutes);
api.use('/dashboard', dashboardRoutes);
api.use('/procurement-dashboard', procurementDashboardRoutes);
api.use('/audit-logs', auditLogRoutes);
api.use('/uploads', uploadRoutes);
api.use('/communication', communicationRoutes);
api.use('/', communicationPublicRoutes);
api.use('/tickets', ticketsRoutes);
api.use('/assets', assetsRoutes);
api.use('/subcontractors', subcontractorsRoutes);
api.use('/subcontractor-payments', subcontractorPaymentsRoutes);
api.use('/bank-accounts', bankAccountsRoutes);
api.use('/bank-transactions', bankTransactionsRoutes);
api.use('/bank-reconciliation', bankReconciliationRoutes);
api.use('/gst', gstSettingsRoutes);
api.use('/gst/sales', gstSalesRoutes);
api.use('/gst/purchases', gstPurchasesRoutes);
api.use('/gst/dashboard', gstDashboardRoutes);
api.use('/gst/setoff', gstSetoffRoutes);
api.use('/gst/payments', gstPaymentsRoutes);
api.use('/gst/reconciliation', gstReconciliationRoutes);
api.use('/gst/reports', gstReportsRoutes);
api.use('/tds/receivable', tdsReceivableRoutes);
api.use('/tds/payable', tdsPayableRoutes);
api.use('/tds/dashboard', tdsDashboardRoutes);
api.use('/tds/deposits', tdsDepositsRoutes);
api.use('/tds/reconciliation', tdsReconciliationRoutes);
api.use('/tds/reports', tdsReportsRoutes);
api.use('/tds/vendor-bills', vendorPaymentsRoutes);

app.use(env.apiPrefix, api);

app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
