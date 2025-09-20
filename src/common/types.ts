import BigNumber from "bignumber.js";

export type ExchangeRate = {
  rate: BigNumber;
  timestamp: Date;
  symbol: Currency;
  crossSymbol: Currency;
};

export const SUPPORTED_CURRENCIES = [
  "ILS",
  "USD",
  "EUR",
  "GBP",
  "AUD",
  "CAD",
  "CHF",
  "JPY",
] as Currency[];
export type Currency = "ILS" | "USD" | "EUR" | "GBP";

export function toCurrency(x: string) {
  if (!SUPPORTED_CURRENCIES.includes(x as Currency)) {
    throw new Error(`${x} is not a supported currency`);
  }

  return x as Currency;
}

export type OptionContract = {
  contractSymbol: string;
  underlyingSymbol: string;
  expirationDate: Date;
  type: "C" | "P";
  strikePrice: BigNumber;
};
