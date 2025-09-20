import BigNumber from "bignumber.js";
import { MONEY_DECIMAL_PLACES, ONE, ZERO } from "../domain/consts";
import { formatMoney } from "./formatting";

export class Money {
  amount: BigNumber;
  currency: string;
  static ZERO = (currency: string): Money => new Money(ZERO, currency);
  static ONE = (currency: string): Money => new Money(ONE, currency);

  constructor(amount: BigNumber.Value, currency: string) {
    this.amount = new BigNumber(amount);
    this.currency = (currency ?? "").toUpperCase();
  }

  comparedTo(amount: BigNumber | Money): number | null {
    if (amount instanceof Money) {
      return this.comparedTo(amount.amount);
    }
    return this.amount.comparedTo(amount);
  }

  add(amount: Money | BigNumber | number): Money {
    if (amount instanceof Money) {
      this.ensureSameCurrency(amount.currency);
      return new Money(this.amount.plus(amount.amount), this.currency);
    }

    return new Money(this.amount.plus(amount), this.currency);
  }

  minus(amount: Money | BigNumber | number): Money {
    if (amount instanceof Money) {
      this.ensureSameCurrency(amount.currency);
      return new Money(this.amount.minus(amount.amount), this.currency);
    }
    return new Money(this.amount.minus(new BigNumber(amount)), this.currency);
  }

  multipliedBy(amount: Money | BigNumber | number): Money {
    if (amount instanceof Money) {
      this.ensureSameCurrency(amount.currency);
      return new Money(this.amount.multipliedBy(amount.amount), this.currency);
    }
    return new Money(this.amount.multipliedBy(amount), this.currency);
  }

  dividedBy(amount: Money | BigNumber | number): Money {
    if (amount instanceof Money) {
      this.ensureSameCurrency(amount.currency);
      return new Money(this.amount.dividedBy(amount.amount), this.currency);
    }
    return new Money(this.amount.dividedBy(amount), this.currency);
  }

  private ensureSameCurrency(currency: string): void {
    if (currency !== this.currency) {
      throw new Error(`Incompatible currency (${this} -> ${currency})`);
    }
  }

  convertTo(currency: string, exchangeRate: BigNumber | number): Money {
    if (this.currency === currency) {
      return this;
    }
    return new Money(
      this.amount
        .multipliedBy(exchangeRate)
        .decimalPlaces(MONEY_DECIMAL_PLACES),
      currency
    );
  }

  static sum(monies: Money[], currency: string): Money {
    const aMoney = monies.find((x) => x.currency !== currency);
    if (aMoney) {
      throw new Error(
        `Incompatible currency (${aMoney.toString()} -> ${currency})`
      );
    }

    const total = monies.reduce(
      (total, current) => total.add(current),
      Money.ZERO(currency)
    );
    total.amount = total.amount.decimalPlaces(MONEY_DECIMAL_PLACES);
    return total;
  }

  orElse(otherMoney: Money): Money {
    return this.amount.isNaN() ? otherMoney : this;
  }

  toString(): string {
    return formatMoney(this);
  }
}
