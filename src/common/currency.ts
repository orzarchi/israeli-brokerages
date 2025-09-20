import currencyToSymbolMap from "currency-symbol-map/map";
import { Currency } from "./types";

const symbolToCurrencyMap = Object.entries(currencyToSymbolMap).reduce<
  Record<string, Currency>
>((acc, [currency, symbol]) => {
  if (typeof symbol === "string") {
    acc[symbol] = currency as Currency;
  }
  return acc;
}, {});

export const parseCurrencyFromSymbol = (symbol: string): Currency | null => {
  switch (symbol) {
    case "$":
      return "USD";
    case "€":
      return "EUR";
    case "₪":
      return "ILS";
    case "£":
      return "GBP";
    default:
      return symbolToCurrencyMap[symbol] ?? null;
  }
};
