import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import {
  useVisit,
  useConfig,
  navigate,
  getDefaultsFromConfigSchema,
  type FetchResponse,
  type VisitReturnType,
} from '@openmrs/esm-framework';
import { useBillableServices } from '../../billable-services/billable-service.resource';
import { processBillPayment } from '../../billing.resource';
import { BillStatus, type MappedBill } from '../../types';
import { configSchema, type BillingConfig } from '../../config-schema';
import { usePaymentModes } from './payment.resource';
import Payments from './payments.component';

const mockUseVisit = vi.mocked(useVisit);
const mockUseConfig = vi.mocked(useConfig<BillingConfig>);
const mockUseBillableServices = vi.mocked(useBillableServices);
const mockUsePaymentModes = vi.mocked(usePaymentModes);
const mockFormatToParts = vi.fn().mockReturnValue([{ type: 'integer', value: '1000' }]);
const mockFormat = vi.fn().mockReturnValue('$1000.00');
const mockResolvedOptions = vi.fn().mockReturnValue({
  locale: 'en-US',
  numberingSystem: 'latn',
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

global.Intl.NumberFormat = vi.fn().mockImplementation(function () {
  this.formatToParts = mockFormatToParts;
  this.format = mockFormat;
  this.resolvedOptions = mockResolvedOptions;
}) as any;
global.Intl.NumberFormat.supportedLocalesOf = vi.fn().mockReturnValue(['en-US']);

vi.mock('../../billing.resource', () => ({
  processBillPayment: vi.fn(),
}));

vi.mock('./payment.resource', () => ({
  updateBillVisitAttribute: vi.fn(),
  usePaymentModes: vi.fn(),
}));

vi.mock('../../billable-services/billable-service.resource', () => ({
  useBillableServices: vi.fn(),
}));

describe('Payments', () => {
  const mockBill: MappedBill = {
    uuid: 'bill-uuid',
    id: 1,
    patientUuid: 'patient-uuid',
    patientName: 'John Doe',
    cashPointUuid: 'cash-point-uuid',
    cashPointName: 'Main Cash Point',
    cashPointLocation: 'Main Hospital',
    cashier: {
      uuid: 'provider-1',
      display: 'Jane Doe',
      links: [
        {
          rel: 'self',
          uri: 'http://example.com/provider/1',
          resourceAlias: 'Jane Doe',
        },
      ],
    },
    payments: [
      {
        uuid: 'payment-1',
        dateCreated: new Date('2023-09-01T12:00:00Z').getTime(),
        amountTendered: 100,
        amount: 80,
        instanceType: {
          uuid: 'instance-1',
          name: 'Credit Card',
          description: 'Credit Card payment',
          retired: false,
        },
        attributes: [],
        voided: false,
        resourceVersion: '1.0',
      },
      {
        uuid: 'payment-2',
        dateCreated: new Date('2023-09-05T14:00:00Z').getTime(),
        amountTendered: 200,
        amount: 180,
        instanceType: {
          uuid: 'instance-2',
          name: 'Cash',
          description: 'Cash payment',
          retired: false,
        },
        attributes: [],
        voided: false,
        resourceVersion: '1.0',
      },
    ],
    receiptNumber: '12345',
    status: BillStatus.PAID,
    identifier: 'invoice-123',
    dateCreated: '2023-09-01T12:00:00Z',
    lineItems: [],
    billingService: 'Billing Service',
    netAmount: 0,
  };

  const mockMutate = vi.fn();
  const mockFinalize = vi.fn();

  beforeEach(() => {
    mockUseVisit.mockReturnValue({ currentVisit: null } as unknown as VisitReturnType);
    mockUseConfig.mockReturnValue({ ...getDefaultsFromConfigSchema(configSchema), defaultCurrency: 'USD' });
    mockUseBillableServices.mockReturnValue({
      billableServices: [],
      isLoading: false,
      isValidating: false,
      error: null,
      mutate: vi.fn(),
    });
    mockUsePaymentModes.mockReturnValue({
      paymentModes: [
        { uuid: '1', name: 'Cash', description: 'Cash payment', retired: false },
        { uuid: '2', name: 'Credit Card', description: 'Credit Card payment', retired: false },
      ],
      isLoading: false,
      error: null,
      mutate: vi.fn(),
    });
  });

  it('renders payment form and history', () => {
    render(<Payments bill={mockBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);
    expect(screen.getByText(/payments/i)).toBeInTheDocument();
    expect(screen.getByText(/total amount:/i)).toBeInTheDocument();
    expect(screen.getByText(/total tendered:/i)).toBeInTheDocument();
  });

  it('displays formatted currency amounts', () => {
    render(<Payments bill={mockBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);
    // Verify that currency formatting is applied (mocked to return '$1000.00')
    const formattedAmounts = screen.getAllByText('$1000.00');
    expect(formattedAmounts.length).toBeGreaterThan(0);
  });

  it('disables Process Payment button when form is invalid', () => {
    render(<Payments bill={mockBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);
    expect(screen.getByText('Process Payment')).toBeDisabled();
  });

  it('navigates to billing dashboard when Discard is clicked', async () => {
    render(<Payments bill={mockBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);
    await userEvent.click(screen.getByText('Discard'));
    expect(navigate).toHaveBeenCalled();
  });

  it('should validate amount is required', () => {
    const billWithAmountDue: MappedBill = {
      ...mockBill,
      totalAmount: 100,
      tenderedAmount: 0,
    };

    render(<Payments bill={billWithAmountDue} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    // Process Payment button should be disabled when no amount is entered
    expect(screen.getByText('Process Payment')).toBeDisabled();
  });

  it('should handle undefined amount values correctly', () => {
    const billWithAmountDue: MappedBill = {
      ...mockBill,
      totalAmount: 100,
      tenderedAmount: 0,
    };

    render(<Payments bill={billWithAmountDue} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    expect(screen.getByText('Process Payment')).toBeDisabled();
  });

  it('should display amount due when there is a balance', () => {
    const billWithBalance: MappedBill = {
      ...mockBill,
      totalAmount: 500,
      tenderedAmount: 200,
    };

    render(<Payments bill={billWithBalance} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    expect(screen.getByText(/amount due:/i)).toBeInTheDocument();
    // The amount due section should be visible for bills with remaining balance
    const formattedAmounts = screen.getAllByText('$1000.00');
    expect(formattedAmounts.length).toBeGreaterThan(0);
  });

  it('should display amount due as absolute value when overpaid', () => {
    const billWithOverpayment: MappedBill = {
      ...mockBill,
      totalAmount: 100,
      tenderedAmount: 150,
    };

    render(<Payments bill={billWithOverpayment} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    // Even with negative amount due (overpayment), the display should show positive value
    expect(screen.getByText(/amount due:/i)).toBeInTheDocument();
    const formattedAmounts = screen.getAllByText('$1000.00');
    expect(formattedAmounts.length).toBeGreaterThan(0);
  });

  it('should not show payment form when amount due is zero or less', () => {
    const fullyPaidBill: MappedBill = {
      ...mockBill,
      totalAmount: 100,
      tenderedAmount: 100,
    };

    render(<Payments bill={fullyPaidBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    expect(screen.queryByPlaceholderText(/enter amount/i)).not.toBeInTheDocument();
  });

  it('should not show payment form when bill is in PENDING state', () => {
    const pendingBill: MappedBill = {
      ...mockBill,
      status: BillStatus.PENDING,
      totalAmount: 100,
      tenderedAmount: 0,
    };

    render(<Payments bill={pendingBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    expect(screen.queryByPlaceholderText(/enter amount/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/select payment method/i)).not.toBeInTheDocument();
  });

  it('should show the finalize empty state with a Finalize bill action when the bill is in PENDING state', () => {
    const pendingBill: MappedBill = {
      ...mockBill,
      status: BillStatus.PENDING,
      totalAmount: 100,
      tenderedAmount: 0,
    };

    render(<Payments bill={pendingBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    expect(screen.getByText(/bill not finalized/i)).toBeInTheDocument();
    expect(screen.getByText(/finalize this bill before recording a payment/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /finalize bill/i })).toBeInTheDocument();
    // The dead-end Process Payment button should not be shown for a pending bill
    expect(screen.queryByText('Process Payment')).not.toBeInTheDocument();
  });

  it('should call onFinalizeBill when the Finalize bill button is clicked on a pending bill', async () => {
    const user = userEvent.setup();
    const pendingBill: MappedBill = {
      ...mockBill,
      status: BillStatus.PENDING,
      totalAmount: 100,
      tenderedAmount: 0,
    };

    render(<Payments bill={pendingBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    await user.click(screen.getByRole('button', { name: /finalize bill/i }));

    expect(mockFinalize).toHaveBeenCalledTimes(1);
  });

  it('should not show the finalize empty state when bill is in POSTED state', () => {
    const postedBill: MappedBill = {
      ...mockBill,
      status: BillStatus.POSTED,
      totalAmount: 100,
      netAmount: 100,
      tenderedAmount: 0,
    };

    render(<Payments bill={postedBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    expect(screen.queryByText(/bill not finalized/i)).not.toBeInTheDocument();
  });

  it('should show payment form when bill is in POSTED state', () => {
    const postedBill: MappedBill = {
      ...mockBill,
      status: BillStatus.POSTED,
      totalAmount: 100,
      netAmount: 100,
      tenderedAmount: 0,
    };

    render(<Payments bill={postedBill} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    expect(screen.getByPlaceholderText(/enter amount/i)).toBeInTheDocument();
    expect(screen.getByText(/select payment method/i)).toBeInTheDocument();
  });

  it('should return null when bill is not provided', () => {
    const { container } = render(<Payments bill={null} mutate={mockMutate} onFinalizeBill={mockFinalize} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('should show payment form when there is amount due', () => {
    const billWithAmountDue: MappedBill = {
      ...mockBill,
      status: BillStatus.POSTED,
      totalAmount: 100,
      netAmount: 100,
      tenderedAmount: 0,
      lineItems: [],
    };

    render(<Payments bill={billWithAmountDue} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    expect(screen.getByPlaceholderText(/enter amount/i)).toBeInTheDocument();
    expect(screen.getByText(/select payment method/i)).toBeInTheDocument();
  });

  it('blocks payment greater than (netAmount - tendered) on a discounted bill', async () => {
    const user = userEvent.setup();
    const mockProcessBillPayment = vi.mocked(processBillPayment);
    mockProcessBillPayment.mockResolvedValue({} as any);

    const billWithDiscount: MappedBill = {
      ...mockBill,
      status: BillStatus.POSTED,
      totalAmount: 500,
      netAmount: 400,
      tenderedAmount: 0,
      payments: [],
      lineItems: [],
    };

    render(<Payments bill={billWithDiscount} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    const methodDropdown = await screen.findByRole('combobox', { name: /payment method/i });
    await user.click(methodDropdown);
    await user.click(screen.getByText('Cash'));

    // 450 > netAmount (400). If the schema bound regressed to totalAmount (500) this would pass.
    await user.type(screen.getByPlaceholderText(/enter amount/i), '450');

    expect(screen.getByText('Process Payment')).toBeDisabled();
    expect(mockProcessBillPayment).not.toHaveBeenCalled();
  });

  it('sends a non-null amount in the payment payload when processing a discounted bill', async () => {
    const user = userEvent.setup();
    const mockProcessBillPayment = vi.mocked(processBillPayment);
    mockProcessBillPayment.mockResolvedValue({} as any);

    const billWithDiscount: MappedBill = {
      ...mockBill,
      status: BillStatus.POSTED,
      totalAmount: 500,
      netAmount: 400,
      tenderedAmount: 0,
      payments: [],
      lineItems: [],
    };

    render(<Payments bill={billWithDiscount} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    const methodDropdown = await screen.findByRole('combobox', { name: /payment method/i });
    await user.click(methodDropdown);
    await user.click(screen.getByText('Cash'));

    await user.type(screen.getByPlaceholderText(/enter amount/i), '100');

    await user.click(screen.getByText('Process Payment'));

    expect(mockProcessBillPayment).toHaveBeenCalledTimes(1);
    const [payload] = mockProcessBillPayment.mock.calls[0];
    expect(payload.amount).toBeTypeOf('number');
    expect(payload.amount).not.toBeNaN();
    expect(payload.amountTendered).toBe(100);
  });

  it('shows a validation message when the amount exceeds the amount due', async () => {
    const user = userEvent.setup();
    const mockProcessBillPayment = vi.mocked(processBillPayment);

    render(
      <Payments
        bill={{
          ...mockBill,
          status: BillStatus.POSTED,
          totalAmount: 500,
          netAmount: 500,
          tenderedAmount: 200,
          payments: [],
        }}
        mutate={mockMutate}
        onFinalizeBill={mockFinalize}
      />,
    );

    await user.click(await screen.findByRole('combobox', { name: /payment method/i }));
    await user.click(screen.getByText('Cash'));
    await user.type(screen.getByPlaceholderText(/enter amount/i), '301');

    expect(await screen.findByText('Payment amount cannot exceed amount due')).toBeInTheDocument();
    expect(screen.getByText('Process Payment')).toBeDisabled();

    await user.clear(screen.getByPlaceholderText(/enter amount/i));
    await user.type(screen.getByPlaceholderText(/enter amount/i), '300');

    expect(screen.queryByText('Payment amount cannot exceed amount due')).not.toBeInTheDocument();
    expect(screen.getByText('Process Payment')).toBeEnabled();
    expect(mockProcessBillPayment).not.toHaveBeenCalled();
  });

  it('submits the selected payment method and amount, then resets the form', async () => {
    const user = userEvent.setup();
    const mockProcessBillPayment = vi.mocked(processBillPayment);
    mockProcessBillPayment.mockResolvedValue({} as FetchResponse);

    render(
      <Payments
        bill={{
          ...mockBill,
          status: BillStatus.POSTED,
          totalAmount: 500,
          netAmount: 500,
          tenderedAmount: 0,
          payments: [],
        }}
        mutate={mockMutate}
        onFinalizeBill={mockFinalize}
      />,
    );

    await user.click(await screen.findByRole('combobox', { name: /payment method/i }));
    await user.click(screen.getByText('Credit Card'));
    await user.type(screen.getByPlaceholderText(/enter amount/i), '250');
    await user.click(screen.getByText('Process Payment'));

    expect(mockProcessBillPayment).toHaveBeenCalledWith(
      { instanceType: '2', amountTendered: 250, amount: 500 },
      'bill-uuid',
    );
    expect(mockMutate).toHaveBeenCalled();
    expect(screen.getByPlaceholderText(/enter amount/i)).toHaveValue(null);
    expect(screen.getByText('Process Payment')).toBeDisabled();
  });

  it('does not submit attributes from a previously selected payment mode', async () => {
    const user = userEvent.setup();
    const mockProcessBillPayment = vi.mocked(processBillPayment);
    mockProcessBillPayment.mockResolvedValue({} as FetchResponse);
    mockUsePaymentModes.mockReturnValue({
      paymentModes: [
        {
          uuid: '1',
          name: 'Mobile money',
          description: 'Mobile money',
          retired: false,
          attributeTypes: [{ uuid: 'attr-ref', name: 'Reference number', required: false }],
        },
        { uuid: '2', name: 'Cash', description: 'Cash', retired: false, attributeTypes: [] },
      ],
      isLoading: false,
      error: null,
      mutate: vi.fn(),
    });

    render(
      <Payments
        bill={{
          ...mockBill,
          status: BillStatus.POSTED,
          totalAmount: 500,
          netAmount: 500,
          tenderedAmount: 0,
          payments: [],
        }}
        mutate={mockMutate}
        onFinalizeBill={mockFinalize}
      />,
    );

    await user.click(await screen.findByRole('combobox', { name: /payment method/i }));
    await user.click(screen.getByText('Mobile money'));
    await user.type(screen.getByLabelText('Reference number'), 'TXN-42');
    await user.click(screen.getByRole('combobox', { name: /payment method/i }));
    await user.click(screen.getByText('Cash'));
    await user.type(screen.getByPlaceholderText(/enter amount/i), '250');
    await user.click(screen.getByText('Process Payment'));

    expect(mockProcessBillPayment).toHaveBeenCalledWith(
      { instanceType: '2', amountTendered: 250, amount: 500 },
      'bill-uuid',
    );
  });

  it('submits payment mode attributes when provided', async () => {
    const user = userEvent.setup();
    const mockProcessBillPayment = vi.mocked(processBillPayment);
    mockProcessBillPayment.mockResolvedValue({} as FetchResponse);
    mockUsePaymentModes.mockReturnValue({
      paymentModes: [
        {
          uuid: '1',
          name: 'Mobile money',
          description: 'Mobile money',
          retired: false,
          attributeTypes: [
            { uuid: 'attr-ref', name: 'Reference number', required: false },
            { uuid: 'attr-phone', name: 'Phone number', required: false },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutate: vi.fn(),
    });

    render(
      <Payments
        bill={{
          ...mockBill,
          status: BillStatus.POSTED,
          totalAmount: 500,
          netAmount: 500,
          tenderedAmount: 0,
          payments: [],
        }}
        mutate={mockMutate}
        onFinalizeBill={mockFinalize}
      />,
    );

    await user.click(await screen.findByRole('combobox', { name: /payment method/i }));
    await user.click(screen.getByText('Mobile money'));
    await user.type(screen.getByPlaceholderText(/enter amount/i), '250');
    await user.type(screen.getByLabelText('Reference number'), 'TXN-42');
    await user.click(screen.getByText('Process Payment'));

    expect(mockProcessBillPayment).toHaveBeenCalledWith(
      {
        instanceType: '1',
        amountTendered: 250,
        amount: 500,
        attributes: [{ attributeType: 'attr-ref', value: 'TXN-42' }],
      },
      'bill-uuid',
    );
  });

  it('does not submit the payment when a required payment mode attribute is empty', async () => {
    const user = userEvent.setup();
    const mockProcessBillPayment = vi.mocked(processBillPayment);
    mockUsePaymentModes.mockReturnValue({
      paymentModes: [
        {
          uuid: '1',
          name: 'Mobile money',
          description: 'Mobile money',
          retired: false,
          attributeTypes: [{ uuid: 'attr-ref', name: 'Reference number', required: true }],
        },
      ],
      isLoading: false,
      error: null,
      mutate: vi.fn(),
    });

    render(
      <Payments
        bill={{
          ...mockBill,
          status: BillStatus.POSTED,
          totalAmount: 500,
          netAmount: 500,
          tenderedAmount: 0,
          payments: [],
        }}
        mutate={mockMutate}
        onFinalizeBill={mockFinalize}
      />,
    );

    await user.click(await screen.findByRole('combobox', { name: /payment method/i }));
    await user.click(screen.getByText('Mobile money'));
    await user.type(screen.getByPlaceholderText(/enter amount/i), '250');
    await user.click(screen.getByText('Process Payment'));

    expect(await screen.findByText('Reference number is required')).toBeInTheDocument();
    expect(mockProcessBillPayment).not.toHaveBeenCalled();
  });

  it('does not block the payment on a retired required attribute', async () => {
    const user = userEvent.setup();
    const mockProcessBillPayment = vi.mocked(processBillPayment);
    mockProcessBillPayment.mockResolvedValue({} as FetchResponse);
    mockUsePaymentModes.mockReturnValue({
      paymentModes: [
        {
          uuid: '1',
          name: 'Mobile money',
          description: 'Mobile money',
          retired: false,
          attributeTypes: [{ uuid: 'attr-old', name: 'Old code', required: true, retired: true }],
        },
      ],
      isLoading: false,
      error: null,
      mutate: vi.fn(),
    });

    render(
      <Payments
        bill={{
          ...mockBill,
          status: BillStatus.POSTED,
          totalAmount: 500,
          netAmount: 500,
          tenderedAmount: 0,
          payments: [],
        }}
        mutate={mockMutate}
        onFinalizeBill={mockFinalize}
      />,
    );

    await user.click(await screen.findByRole('combobox', { name: /payment method/i }));
    await user.click(screen.getByText('Mobile money'));
    await user.type(screen.getByPlaceholderText(/enter amount/i), '250');
    await user.click(screen.getByText('Process Payment'));

    expect(mockProcessBillPayment).toHaveBeenCalledWith(
      { instanceType: '1', amountTendered: 250, amount: 500 },
      'bill-uuid',
    );
  });

  it('should display process payment button', () => {
    const billWithAmountDue: MappedBill = {
      ...mockBill,
      totalAmount: 100,
      tenderedAmount: 0,
      lineItems: [],
    };

    render(<Payments bill={billWithAmountDue} mutate={mockMutate} onFinalizeBill={mockFinalize} />);

    // Process payment button should be visible
    expect(screen.getByText('Process Payment')).toBeInTheDocument();
    // Button should be disabled when no payment methods are added
    expect(screen.getByText('Process Payment')).toBeDisabled();
  });
});
