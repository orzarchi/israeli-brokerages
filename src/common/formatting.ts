import { format, formatISO } from 'date-fns';
import { Money } from '@ordernet/common/Money';
import { isEmptyNumber } from '@ordernet/common/utils';
import getSymbolFromCurrency from 'currency-symbol-map';
import BigNumber from 'bignumber.js';
import { formatInTimeZone } from 'date-fns-tz';
import { ACCOUNT_TZ } from '@ordernet/common/consts';

export const formatISODateString = (date: Date) => {
  return formatISO(date, { representation: 'date' });
};

export const formatISODateStringInIsraelTZ = (date: Date) => {
  return formatInTimeZone(date, ACCOUNT_TZ, 'yyyy-MM-dd');
};
export const formatISODateTimeString = (date: Date) => {
  return formatISO(date, { format: 'basic' }).split('+')[0];
};

export const formatLocaleDateString = (date: Date) => {
  return format(date, 'dd/MM/yyyy');
};

export const formatLocaleDateTimeString = (date: Date) => {
  return format(date, 'dd/MM HH:mm');
};

export const formatCurrency = (currency: string) => {
  const normalized = currency.toUpperCase();
  return getSymbolFromCurrency(normalized) ?? normalized;
};
export const formatMoney = (aMoney: Money | null | undefined, precision = 2, placeholder = '...') => {
  if (!aMoney || isEmptyNumber(aMoney.amount)) {
    return placeholder;
  }
  const textValue = aMoney.amount.isNegative()
    ? `(${aMoney.amount.negated().toFormat(precision)})`
    : aMoney.amount.toFormat(precision);
  return `${formatCurrency(aMoney.currency)}${textValue}`;
};
export const formatPercent = (
  value: BigNumber.Value | null | undefined,
  precision = 2,
  placeholder = '...'
) => {
  if (value === null || value === undefined) {
    return placeholder;
  }

  const amount = new BigNumber(value).multipliedBy(100);
  if (amount.isNaN()) {
    return placeholder;
  }

  const textValue = amount.isNegative()
    ? `(${amount.negated().toFormat(precision)})`
    : amount.toFormat(precision);

  return `${textValue}%`;
};
export const formatNumber = (
  value: BigNumber.Value | null | undefined,
  precision = 2,
  placeholder = ''
) => {
  if (value === null || value === undefined) {
    return placeholder;
  }

  const amount = new BigNumber(value);
  if (amount.isNaN()) {
    return placeholder;
  }

  return amount.isNegative()
    ? `(${amount.negated().toFormat(precision)})`
    : amount.toFormat(precision);
};
