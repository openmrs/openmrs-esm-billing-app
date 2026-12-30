import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { getDefaultsFromConfigSchema, launchWorkspace2, useConfig } from '@openmrs/esm-framework';
import { configSchema, type BillingConfig } from '../config-schema';
import { useBills } from '../billing.resource';
import BillHistory from './bill-history.component';

const mockUseConfig = vi.mocked(useConfig<BillingConfig>);
const mockUseBills = vi.mocked<typeof useBills>(useBills);

vi.mock('../billing.resource', () => ({
  useBills: vi.fn(() => ({
    bills: mockBillData,
    isLoading: false,
    isValidating: false,
    error: null,
  })),
}));

window.i18next = {
  language: 'en-US',
} as any;

const testProps = {
  patientUuid: 'some-uuid',
};

const mockBillData = [
  { uuid: '1', patientName: 'John Doe', identifier: '12345678', billingService: 'Checkup', totalAmount: 500 },
  { uuid: '2', patientName: 'John Doe', identifier: '12345678', billingService: 'Consulatation', totalAmount: 600 },
  { uuid: '3', patientName: 'John Doe', identifier: '12345678', billingService: 'Child services', totalAmount: 700 },
  { uuid: '4', patientName: 'John Doe', identifier: '12345678', billingService: 'Medication', totalAmount: 800 },
  { uuid: '5', patientName: 'John Doe', identifier: '12345678', billingService: 'Lab', totalAmount: 900 },
  { uuid: '6', patientName: 'John Doe', identifier: '12345678', billingService: 'Pharmacy', totalAmount: 400 },
  { uuid: '7', patientName: 'John Doe', identifier: '12345678', billingService: 'Nutrition', totalAmount: 300 },
  { uuid: '8', patientName: 'John Doe', identifier: '12345678', billingService: 'Physiotherapy', totalAmount: 200 },
  { uuid: '9', patientName: 'John Doe', identifier: '12345678', billingService: 'Dentist', totalAmount: 1100 },
  { uuid: '10', patientName: 'John Doe', identifier: '12345678', billingService: 'Neuro', totalAmount: 1200 },
  { uuid: '11', patientName: 'John Doe', identifier: '12345678', billingService: 'Outpatient', totalAmount: 1050 },
  { uuid: '12', patientName: 'John Doe', identifier: '12345678', billingService: 'MCH', totalAmount: 1300 },
];

describe('BillHistory', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({ ...getDefaultsFromConfigSchema(configSchema), defaultCurrency: 'USD' });
  });

  it('should render loading datatable skeleton', () => {
    mockUseBills.mockReturnValueOnce({
      isLoading: true,
      isValidating: false,
      error: null,
      bills: [],
      mutate: vi.fn(),
    });
    render(<BillHistory {...testProps} />);
    const loadingSkeleton = screen.getByRole('table');
    expect(loadingSkeleton).toBeInTheDocument();
    expect(loadingSkeleton).toHaveClass('cds--skeleton cds--data-table cds--data-table--zebra');
  });

  it('should render error state when API call fails', () => {
    mockUseBills.mockReturnValueOnce({
      isLoading: false,
      isValidating: false,
      error: new Error('some error'),
      bills: [],
      mutate: vi.fn(),
    });
    render(<BillHistory {...testProps} />);
    const errorState = screen.getByText(/Error/);
    expect(errorState).toBeInTheDocument();
  });

  it('should render bills table', async () => {
    const user = userEvent.setup();
    mockUseBills.mockReturnValueOnce({
      isLoading: false,
      isValidating: false,
      error: null,
      bills: mockBillData as any,
      mutate: vi.fn(),
    });
    render(<BillHistory {...testProps} />);

    // Verify headers
    expect(screen.getByText('Bill date')).toBeInTheDocument();
    expect(screen.getByText('Invoice number')).toBeInTheDocument();

    const tableRowGroup = screen.getAllByRole('rowgroup');
    expect(tableRowGroup).toHaveLength(2);

    // Page navigation should work as expected
    const nextPageButton = screen.getByRole('button', { name: /Next page/ });
    const prevPageButton = screen.getByRole('button', { name: /Previous page/ });

    expect(nextPageButton).toBeInTheDocument();
    expect(prevPageButton).toBeInTheDocument();

    // Check pagination text (using translation keys since we mocked the translator)
    await user.click(nextPageButton);
    await user.click(prevPageButton);

    // clicking the row should expand the row
    const expandAllRowButton = screen.getByRole('button', { name: /Expand all rows/ });
    expect(expandAllRowButton).toBeInTheDocument();
    await user.click(expandAllRowButton);
  });

  describe('page size', () => {
    const mockBills = (count: number) =>
      mockUseBills.mockReturnValue({
        isLoading: false,
        isValidating: false,
        error: null,
        bills: Array.from({ length: count }, (_, index) => ({
          ...mockBillData[0],
          uuid: `bill-${index + 1}`,
          receiptNumber: `INV-${index + 1}`,
          dateCreated: '2024-01-01',
        })) as any,
        mutate: vi.fn(),
      });

    const getInvoiceNumbers = () =>
      screen.queryAllByRole('cell', { name: /^INV-\d+$/ }).map((cell) => cell.textContent);
    const invoiceNumbers = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, index) => `INV-${from + index}`);

    it('shows as many bills as the page size that is picked, and the rest on the next page', async () => {
      const user = userEvent.setup();
      mockBills(25);
      render(<BillHistory {...testProps} />);
      expect(getInvoiceNumbers()).toEqual(invoiceNumbers(1, 10));

      await user.selectOptions(screen.getByRole('combobox', { name: /items per page/i }), '20');
      expect(getInvoiceNumbers()).toEqual(invoiceNumbers(1, 20));

      await user.click(screen.getByRole('button', { name: /next page/i }));
      expect(getInvoiceNumbers()).toEqual(invoiceNumbers(21, 25));
    });

    it('keeps the page size menu when all bills fit on one page', async () => {
      const user = userEvent.setup();
      mockBills(12);
      render(<BillHistory {...testProps} />);

      await user.selectOptions(screen.getByRole('combobox', { name: /items per page/i }), '20');
      expect(getInvoiceNumbers()).toEqual(invoiceNumbers(1, 12));

      await user.selectOptions(screen.getByRole('combobox', { name: /items per page/i }), '10');
      expect(getInvoiceNumbers()).toEqual(invoiceNumbers(1, 10));
    });

    it('uses the configured page size', () => {
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(configSchema),
        defaultCurrency: 'USD',
        pageSize: 20,
      });
      mockBills(15);
      render(<BillHistory {...testProps} />);

      expect(getInvoiceNumbers()).toEqual(invoiceNumbers(1, 15));
      expect(screen.queryByRole('combobox', { name: /items per page/i })).not.toBeInTheDocument();
    });
  });

  it('should render empty state view when there are no bills', () => {
    mockUseBills.mockReturnValueOnce({
      isLoading: false,
      isValidating: false,
      error: null,
      bills: [],
      mutate: vi.fn(),
    });
    render(<BillHistory {...testProps} />);
    const emptyState = screen.getByText(/There are no bills to display./);
    expect(emptyState).toBeInTheDocument();
  });

  it('should show overflow menu with "Add items to bill" for PENDING bills', async () => {
    const user = userEvent.setup();
    const pendingBill = {
      ...mockBillData[0],
      status: 'PENDING',
      dateCreated: '2024-01-01',
      receiptNumber: 'REC-001',
      lineItems: [{ uuid: 'item-1', item: 'Test', quantity: 1, price: 100, status: 'PENDING' }],
    };
    mockUseBills.mockReturnValueOnce({
      isLoading: false,
      isValidating: false,
      error: null,
      bills: [pendingBill] as any,
      mutate: vi.fn(),
    });
    render(<BillHistory {...testProps} />);

    const overflowMenu = screen.getByTestId('action-menu-1');
    await user.click(overflowMenu);

    expect(screen.getByText(/add items to bill/i)).toBeInTheDocument();
  });

  it('should not show overflow menu for PAID bills', () => {
    const paidBill = {
      ...mockBillData[0],
      status: 'PAID',
      dateCreated: '2024-01-01',
      receiptNumber: 'REC-001',
      lineItems: [{ uuid: 'item-1', item: 'Test', quantity: 1, price: 100, status: 'PAID' }],
    };
    mockUseBills.mockReturnValueOnce({
      isLoading: false,
      isValidating: false,
      error: null,
      bills: [paidBill] as any,
      mutate: vi.fn(),
    });
    render(<BillHistory {...testProps} />);

    expect(screen.queryByTestId('action-menu-1')).not.toBeInTheDocument();
  });

  it('should launch workspace with billUuid when "Add items to bill" is clicked', async () => {
    const user = userEvent.setup();
    const mockMutate = vi.fn();
    const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
    const pendingBill = {
      ...mockBillData[0],
      status: 'PENDING',
      dateCreated: '2024-01-01',
      receiptNumber: 'REC-001',
      lineItems: [{ uuid: 'item-1', item: 'Test', quantity: 1, price: 100, status: 'PENDING' }],
    };
    mockUseBills.mockReturnValueOnce({
      isLoading: false,
      isValidating: false,
      error: null,
      bills: [pendingBill] as any,
      mutate: mockMutate,
    });
    render(<BillHistory {...testProps} />);

    const overflowMenu = screen.getByTestId('action-menu-1');
    await user.click(overflowMenu);

    const addItemsMenuItem = screen.getByText(/add items to bill/i);
    await user.click(addItemsMenuItem);

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('patient-chart-billing-form-workspace', {
      patientUuid: 'some-uuid',
      billUuid: '1',
      onMutate: mockMutate,
    });
  });
});
