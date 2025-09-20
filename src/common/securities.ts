import { Currency } from "./types";
import { isSameExchange } from "../domain/exchanges";

export class SecurityMinimalIdentifier {
  isin?: string;
  symbol!: string;
  internationalSymbol?: string;
  currency!: Currency;
  exchange?: string;

  constructor({
    currency,
    symbol,
    internationalSymbol,
    exchange,
    isin,
  }: Omit<SecurityMinimalIdentifier, "toString" | "isEqual">) {
    Object.assign(this, {
      currency,
      symbol,
      internationalSymbol,
      exchange,
      isin,
    });
  }

  toString() {
    return [
      this.isin,
      this.symbol,
      this.internationalSymbol,
      this.currency,
      this.exchange,
    ]
      .filter((x) => !!x)
      .join("-");
  }

  isEqual(other: SecurityMinimalIdentifier) {
    return securitiesMatch(this, other);
  }
}

export type SecurityIdentifierWithName = Omit<
  SecurityMinimalIdentifier,
  "isEqual" | "toString"
> & {
  name: string;
};

export const securitiesMatch = (
  aStock: Omit<SecurityMinimalIdentifier, "isEqual">,
  otherStock: Omit<SecurityMinimalIdentifier, "isEqual">,
  matchExchange = true
) => {
  if (!aStock || !otherStock) {
    return false;
  }

  if (aStock.currency !== otherStock.currency) {
    return false;
  }

  if (aStock.isin && otherStock.isin) {
    return aStock.isin === otherStock.isin;
  }

  return (
    aStock.symbol === otherStock.symbol &&
    (!matchExchange ||
      !otherStock.exchange ||
      !aStock.exchange ||
      isSameExchange(aStock.exchange, otherStock.exchange))
  );
};
