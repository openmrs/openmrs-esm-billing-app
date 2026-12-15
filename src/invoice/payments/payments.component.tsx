import React, { useRef, useState } from 'react';
import { Button, Layer, Tile } from '@carbon/react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { CardHeader, navigate, openmrsFetch, showSnackbar, useConfig } from '@openmrs/esm-framework';
import { useSWRConfig } from 'swr';
import { InvoiceBreakDown } from './invoice-breakdown/invoice-breakdown.component';
import PaymentForm from './payment-form/payment-form.component';
import PaymentHistory from './payment-history/payment-history.component';
import { processBillPayment, patientPaymentStatusCacheKey } from '../../billing.resource';
import { updateBillVisitAttribute } from './payment.resource';
import { convertToCurrency } from '../../helpers';
import { apiBasePath } from '../../constants';
import { BillStatus, RefundStatus, type MappedBill } from '../../types';
import { type BillingConfig } from '../../config-schema';
import styles from './payments.scss';

type PaymentProps = {
  bill: MappedBill;
  mutate: () => void;
  onFinalizeBill: () => void;
};

export type Payment = { method: string; amount: number | undefined; referenceCode?: number | string };

export type PaymentFormValue = {
  payment: Payment;
};

const Payments: React.FC<PaymentProps> = ({ bill, mutate, onFinalizeBill }) => {
  const { t } = useTranslation();
  const { mutate: swrMutate } = useSWRConfig();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const paymentSchema = z.object({
    method: z.string().refine((value) => !!value, 'Payment method is required'),
    amount: z
      .number({
        required_error: t('amountRequired', 'Amount is required'),
        invalid_type_error: t('amountRequired', 'Amount is required'),
      })
      .positive({ message: t('amountMustBePositive', 'Amount must be greater than 0') })
      .max((bill?.netAmount ?? 0) - (bill?.tenderedAmount ?? 0), {
        message: t('paymentAmountCannotExceedAmountDue', 'Payment amount cannot exceed amount due'),
      }),
    referenceCode: z.union([z.number(), z.string()]).optional(),
  });

  const paymentFormSchema = z.object({ payment: paymentSchema });
  const { defaultCurrency, patientCategory } = useConfig<BillingConfig>();
  const defaultPaymentValues: PaymentFormValue = {
    payment: { method: '', amount: undefined, referenceCode: '' },
  };

  const methods = useForm<PaymentFormValue>({
    mode: 'all',
    defaultValues: defaultPaymentValues,
    resolver: zodResolver(paymentFormSchema),
  });

  const formValues = useWatch({
    name: 'payment',
    control: methods.control,
    defaultValue: defaultPaymentValues.payment,
  });

  const handleNavigateToBillingDashboard = () =>
    navigate({
      to: window.getOpenmrsSpaBase() + 'home/billing',
    });

  if (!bill) {
    return null;
  }

  const refundTotal = (bill.refunds ?? [])
    .filter((r) => r.status === RefundStatus.COMPLETED)
    .reduce((sum, r) => sum + r.refundAmount, 0);

  const amountDue = (bill.netAmount ?? 0) - (bill.tenderedAmount ?? 0);
  const isPending = bill.status === BillStatus.PENDING;

  const handleProcessPayment = async () => {
    if (!formValues?.method || formValues.amount == null || isSubmittingRef.current) {
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      const amountTendered = Number(formValues.amount);
      await processBillPayment(
        {
          instanceType: formValues.method,
          amountTendered,
          amount: bill.totalAmount ?? 0,
        },
        bill.uuid,
      );

      const visitUuid = bill.visitUuid;
      let shouldClearPendingPayment = false;

      if (visitUuid && patientCategory?.formPayloadPending) {
        try {
          const updatedBillResponse = await openmrsFetch<{ status?: string }>(
            `${apiBasePath}bill/${bill.uuid}?v=custom:(uuid,status)`,
          );
          shouldClearPendingPayment = updatedBillResponse?.data?.status === BillStatus.PAID;
        } catch {
          const remainingAmount = amountDue - amountTendered;
          shouldClearPendingPayment = remainingAmount <= 0.000001;
        }
      }

      let visitFlagWarning = false;
      if (shouldClearPendingPayment) {
        try {
          await updateBillVisitAttribute(visitUuid, patientCategory?.formPayloadPending);
        } catch {
          visitFlagWarning = true;
        }
      }

      showSnackbar({
        title: t('billPayment', 'Bill payment'),
        subtitle: visitFlagWarning
          ? t(
              'visitPendingPaymentNotCleared',
              'Payment recorded, but the visit pending payment flag could not be updated.',
            )
          : t('paymentProcessedSuccessfully', 'Payment processed successfully'),
        kind: visitFlagWarning ? 'warning' : 'success',
      });
      methods.reset(defaultPaymentValues);
      mutate();
      swrMutate(patientPaymentStatusCacheKey(bill.patientUuid));
    } catch (error) {
      showSnackbar({
        title: t('errorProcessingPayment', 'Error processing payment'),
        kind: 'error',
        subtitle: error?.message,
      });
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <FormProvider {...methods}>
      <div className={styles.wrapper}>
        <div className={styles.paymentContainer}>
          <CardHeader title={t('payments', 'Payments')}>
            <span></span>
          </CardHeader>
          <div>
            {isPending ? (
              <div className={styles.pendingEmptyState}>
                <Layer>
                  <Tile className={styles.pendingEmptyStateTile}>
                    <p className={styles.pendingEmptyStateContent}>{t('billNotFinalized', 'Bill not finalized')}</p>
                    <p className={styles.pendingEmptyStateHelper}>
                      {t('finalizeBillToRecordPayment', 'Finalize this bill before recording a payment.')}
                    </p>
                    <Button className={styles.finalizeButton} kind="primary" size="sm" onClick={onFinalizeBill}>
                      {t('finalizeBill', 'Finalize bill')}
                    </Button>
                  </Tile>
                </Layer>
              </div>
            ) : (
              <>
                <PaymentHistory bill={bill} />
                <PaymentForm disablePayment={amountDue <= 0} />
              </>
            )}
          </div>
        </div>
        <div className={styles.divider} />
        <div className={styles.paymentTotals}>
          <InvoiceBreakDown
            label={t('totalAmount', 'Total amount')}
            value={convertToCurrency(bill.totalAmount ?? 0, defaultCurrency)}
          />
          <InvoiceBreakDown
            label={t('totalTendered', 'Total tendered')}
            value={convertToCurrency(bill.tenderedAmount ?? 0, defaultCurrency)}
          />
          <InvoiceBreakDown
            label={t('discount', 'Discount')}
            value={`- ${convertToCurrency((bill.totalAmount ?? 0) - (bill.netAmount ?? 0), defaultCurrency)}`}
          />
          <InvoiceBreakDown
            label={t('refunds', 'Refunds')}
            value={`- ${convertToCurrency(refundTotal, defaultCurrency)}`}
          />
          <InvoiceBreakDown
            hasBalance={amountDue < 0}
            label={t('amountDue', 'Amount due')}
            value={convertToCurrency(amountDue, defaultCurrency)}
          />
          <div className={styles.processPayments}>
            <Button onClick={handleNavigateToBillingDashboard} kind="secondary">
              {t('discard', 'Discard')}
            </Button>
            {!isPending && (
              <Button
                onClick={handleProcessPayment}
                disabled={
                  isSubmitting || !formValues?.method || formValues.amount == null || !methods.formState.isValid
                }>
                {t('processPayment', 'Process Payment')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </FormProvider>
  );
};

export default Payments;
