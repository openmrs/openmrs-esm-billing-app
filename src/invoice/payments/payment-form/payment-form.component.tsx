import React, { useEffect, useMemo } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Dropdown, NumberInput, NumberInputSkeleton, TextInput } from '@carbon/react';
import { ErrorState } from '@openmrs/esm-framework';
import { type PaymentFormValue } from '../payments.component';
import { usePaymentModes } from '../payment.resource';
import styles from './payment-form.scss';

type PaymentFormProps = {
  disablePayment: boolean;
};

const PaymentForm: React.FC<PaymentFormProps> = ({ disablePayment }) => {
  const { t } = useTranslation();
  const {
    control,
    formState: { errors },
    getValues,
    setValue,
  } = useFormContext<PaymentFormValue>();
  const { paymentModes, isLoading, error } = usePaymentModes();
  const selectedMethod = useWatch({ control, name: 'payment.method' });
  const selectedMode = paymentModes?.find((m) => m.uuid === selectedMethod);
  const attributeTypes = useMemo(
    () =>
      (selectedMode?.attributeTypes ?? [])
        .filter((attributeType) => !attributeType.retired)
        .sort((a, b) => (a.attributeOrder ?? 0) - (b.attributeOrder ?? 0)),
    [selectedMode],
  );

  useEffect(() => {
    const currentValues = getValues('payment.attributes') ?? {};
    const nextValues: Record<string, string> = {};
    attributeTypes.forEach((attributeType) => {
      nextValues[attributeType.uuid] = currentValues?.[attributeType.uuid] ?? '';
    });
    setValue('payment.attributes', nextValues, { shouldDirty: false, shouldValidate: true });
  }, [attributeTypes, getValues, setValue]);

  if (isLoading) {
    return <NumberInputSkeleton />;
  }

  if (error) {
    return (
      <div className={styles.errorPaymentContainer}>
        <ErrorState headerTitle={t('errorLoadingPaymentModes', 'Error loading payment modes')} error={error} />
      </div>
    );
  }

  if (disablePayment) {
    return null;
  }

  return (
    <div className={styles.container}>
      <div className={styles.paymentMethodContainer}>
        <Controller
          control={control}
          name="payment.method"
          render={({ field }) => (
            <Dropdown
              id="paymentMethod"
              selectedItem={paymentModes?.find((m) => m.uuid === field.value) ?? null}
              onChange={({ selectedItem }) => field.onChange(selectedItem?.uuid ?? '')}
              titleText={t('paymentMethod', 'Payment method')}
              label={t('selectPaymentMethod', 'Select payment method')}
              items={paymentModes}
              itemToString={(item) => (item ? item.name : '')}
              invalid={!!errors?.payment?.method}
              invalidText={errors?.payment?.method?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="payment.amount"
          render={({ field }) => (
            <NumberInput
              allowEmpty
              disableWheel
              hideSteppers
              id="paymentAmount"
              invalid={!!errors?.payment?.amount}
              invalidText={errors?.payment?.amount?.message}
              label={t('amount', 'Amount')}
              onChange={(_, { value }) => {
                const numValue = value === '' || value === undefined ? undefined : Number(value);
                field.onChange(numValue);
              }}
              placeholder={t('enterAmount', 'Enter amount')}
              value={field.value ?? ''}
            />
          )}
        />
        {attributeTypes.map((attributeType) => (
          <Controller
            key={attributeType.uuid}
            name={`payment.attributes.${attributeType.uuid}` as const}
            control={control}
            render={({ field }) => (
              <TextInput
                id={`payment-attribute-${attributeType.uuid}`}
                labelText={attributeType.name}
                name={field.name}
                onBlur={field.onBlur}
                onChange={field.onChange}
                placeholder={t('enterAttributeValue', 'Enter {{name}}', { name: attributeType.name.toLowerCase() })}
                type="text"
                value={field.value ?? ''}
                invalid={!!errors?.payment?.attributes?.[attributeType.uuid]}
                invalidText={errors?.payment?.attributes?.[attributeType.uuid]?.message as string}
              />
            )}
          />
        ))}
      </div>
    </div>
  );
};

export default PaymentForm;
