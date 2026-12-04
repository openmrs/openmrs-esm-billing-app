import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mockAccess = { hasPrivilege: true };
const mockConfig = { billableServicesManagement: { privilege: '' } };

vi.mock('@openmrs/esm-framework', () => ({
  useConfig: vi.fn(() => mockConfig),
  useLeftNav: vi.fn(),
  useLayoutType: vi.fn(() => 'desktop'),
  isDesktop: vi.fn(() => true),
  ErrorState: vi.fn(({ headerTitle }) => <div>Error state: {headerTitle}</div>),
  UserHasAccess: vi.fn(({ fallback, children }) => (mockAccess.hasPrivilege ? children : fallback ?? null)),
  WorkspaceContainer: vi.fn(() => null),
}));

vi.mock('./dashboard/dashboard.component', () => ({ default: () => <div>Dashboard content</div> }));
vi.mock('../billing-header/billing-header.component', () => ({
  default: ({ title }: { title: string }) => <div>{title}</div>,
}));
vi.mock('./cash-point/cash-point-configuration.component', () => ({ default: () => <div /> }));
vi.mock('./payment-modes/payment-modes-config.component', () => ({ default: () => <div /> }));
vi.mock('../discounts/admin/discount-requests.component', () => ({ default: () => <div /> }));
vi.mock('../refunds/admin/refund-requests.component', () => ({ default: () => <div /> }));

import BillableServiceHome from './billable-services-home.component';

describe('BillableServiceHome', () => {
  beforeEach(() => {
    mockAccess.hasPrivilege = true;
    mockConfig.billableServicesManagement.privilege = '';
    window.history.pushState({}, '', '/spa/billable-services/');
  });

  it('renders the page for all users when no privilege is configured', () => {
    render(<BillableServiceHome />);

    expect(screen.getByText('Billable services management')).toBeInTheDocument();
    expect(screen.getByText('Dashboard content')).toBeInTheDocument();
  });

  it('renders the page when the user has the configured privilege', () => {
    mockConfig.billableServicesManagement.privilege = 'Manage Cashier Metadata';

    render(<BillableServiceHome />);

    expect(screen.getByText('Billable services management')).toBeInTheDocument();
    expect(screen.getByText('Dashboard content')).toBeInTheDocument();
  });

  it('renders an error state instead of the page when the user lacks the configured privilege', () => {
    mockConfig.billableServicesManagement.privilege = 'Manage Cashier Metadata';
    mockAccess.hasPrivilege = false;

    render(<BillableServiceHome />);

    expect(screen.getByText(/error state/i)).toBeInTheDocument();
    expect(screen.queryByText('Billable services management')).not.toBeInTheDocument();
    expect(screen.queryByText('Dashboard content')).not.toBeInTheDocument();
  });
});
