import { getCoreTranslation } from '@openmrs/esm-framework';
import { type Payment, type LineItem } from '../types';

// amount already paid
export function calculateTotalAmountTendered(payments: Array<Payment>) {
  return Array.isArray(payments)
    ? payments.reduce((totalAmount, item) => {
        // Ensure that "amount" property is present and numeric
        if (typeof item.amount === 'number' && item.voided !== true) {
          return totalAmount + item.amount;
        }
        return totalAmount;
      }, 0)
    : 0;
}

// balance
export function calculateTotalBalance(lineItems: Array<LineItem>, payments: Array<Payment>) {
  return Math.min(this.calculateTotalAmount(lineItems) - this.calculateTotalAmountTendered(payments));
}

// total bill
export function calculateTotalAmount(lineItems: Array<LineItem>) {
  return Array.isArray(lineItems)
    ? lineItems.reduce((totalAmount, item) => {
        // Ensure that "price" and "quantity" properties are present and numeric
        if (typeof item.price === 'number' && typeof item.quantity === 'number' && item.voided !== true) {
          return totalAmount + item.price * item.quantity;
        }
        return totalAmount;
      }, 0)
    : 0;
}

/**
 * Rounds an amount to the two decimals that the backend stores. Use it before comparing calculated amounts,
 * because floating point math isn't exact: 3 * 2.4 is 7.199999999999999.
 */
export const roundAmount = (amount: number) => Number(amount.toFixed(2));

export const convertToCurrency = (amountToConvert: number, currencyType?: string) => {
  const locale = window.i18next?.language?.substring(0, 2) ?? '';
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyType,
    minimumFractionDigits: 2,
  });

  let formattedAmount = formatter.format(Math.abs(amountToConvert));

  if (amountToConvert < 0) {
    formattedAmount = `(${formattedAmount})`;
  }

  return formattedAmount;
};

export const getGender = (gender: string, t) => {
  switch (gender) {
    case 'male':
      return getCoreTranslation('male');
    case 'female':
      return getCoreTranslation('female');
    case 'other':
      return getCoreTranslation('other');
    case 'unknown':
      return getCoreTranslation('unknown');
    default:
      return gender;
  }
};
