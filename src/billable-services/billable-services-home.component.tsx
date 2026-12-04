import React from 'react';
import classNames from 'classnames';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ErrorState,
  UserHasAccess,
  useConfig,
  useLeftNav,
  WorkspaceContainer,
  useLayoutType,
  isDesktop,
} from '@openmrs/esm-framework';
import BillableServicesDashboard from './dashboard/dashboard.component';
import BillingHeader from '../billing-header/billing-header.component';
import CashPointConfiguration from './cash-point/cash-point-configuration.component';
import PaymentModesConfig from './payment-modes/payment-modes-config.component';
import DiscountRequests from '../discounts/admin/discount-requests.component';
import RefundRequests from '../refunds/admin/refund-requests.component';
import styles from './billable-services.scss';

const BillableServiceHome: React.FC = () => {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const { billableServicesManagement } = useConfig();
  const basePath = `${window.spaBase}/billable-services`;

  useLeftNav({ name: 'billable-services-left-panel-slot', basePath });

  const pageContent = (
    <BrowserRouter basename={basePath}>
      <div className={styles.pageWrapper}>
        <main className={classNames(styles.pageContent, { [styles.hasLeftNav]: isDesktop(layout) })}>
          <BillingHeader title={t('billableServicesManagement', 'Billable services management')} />
          <Routes>
            <Route path="/" element={<BillableServicesDashboard />} />
            <Route path="/cash-point-config" element={<CashPointConfiguration />} />
            <Route path="/payment-modes-config" element={<PaymentModesConfig />} />
            <Route path="/discount-requests" element={<DiscountRequests />} />
            <Route path="/refund-requests" element={<RefundRequests />} />
          </Routes>
        </main>
      </div>
      <WorkspaceContainer contextKey="billable-services" />
    </BrowserRouter>
  );

  if (!billableServicesManagement.privilege) {
    return pageContent;
  }

  return (
    <UserHasAccess
      privilege={billableServicesManagement.privilege}
      fallback={
        <ErrorState
          headerTitle={t('billableServicesManagement', 'Billable services management')}
          error={{ response: { status: 403, statusText: 'Forbidden' } }}
        />
      }>
      {pageContent}
    </UserHasAccess>
  );
};

export default BillableServiceHome;
