import { Money } from './Money';
import BigNumber from 'bignumber.js';

export type Quote = {
  created?: Date;
  amount: Money;
  timestamp: Date;
  symbol: string;
  exchange?: string;
};

export type ExchangeRate = {
  rate: BigNumber;
  timestamp: Date;
  symbol: Currency;
  crossSymbol: Currency;
};

export type ExchangeRateRequest = {
  date: Date;
  currency: Currency;
};

export type QuoteRequest = {
  date: Date;
  symbol: string;
  currency: Currency;
};

export type QuoteBatch = { [x: string]: Quote };
export const SUPPORTED_CURRENCIES = [
  'ILS',
  'USD',
  'EUR',
  'GBP',
  'AUD',
  'CAD',
  'CHF',
  'JPY',
] as Currency[];
export type Currency = 'ILS' | 'USD' | 'EUR' | 'GBP';
export type ExchangeRateBatch = Partial<{ [currency in Currency]: ExchangeRate }>;

export function toCurrency(x: string) {
  if (!SUPPORTED_CURRENCIES.includes(x as Currency)) {
    throw new Error(`${x} is not a supported currency`);
  }

  return x as Currency;
}

export type LatestQuotesRequest = { [symbol: string]: { currency: Currency; exchange?: string } };
export type OptionContract = {
  contractSymbol: string;
  underlyingSymbol: string;
  expirationDate: Date;
  type: 'C' | 'P';
  strikePrice: BigNumber;
};
