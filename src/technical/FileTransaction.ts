import BigNumber from "bignumber.js";
import {
  formatISODateString,
  formatLocaleDateString,
} from "../common/formatting";
import {
  ACCOUNT_CURRENCY,
  ORDERNET_CALCULATION_DECIMAL_PLACES,
  ZERO,
} from "../domain/consts";
import crypto from "crypto";
import { Currency } from "../common/types";

export default class FileTransaction {
  date: Date = new Date(0);
  symbol = "";
  quantity: BigNumber = ZERO;
  price: BigNumber = ZERO;
  inbound: BigNumber = ZERO;
  outbound: BigNumber = ZERO;
  notes = "";
  type = "";
  balance: BigNumber = ZERO;
  commission: BigNumber = ZERO;
  approximateCapitalGainsTax: BigNumber = ZERO;
  currency: Currency | null = null;

  get cost(): BigNumber {
    return this.quantity.multipliedBy(this.price);
  }

  get calculatedCommission(): BigNumber {
    if (this.currency && this.currency !== ACCOUNT_CURRENCY) {
      return this.commission || ZERO;
    }
    let commission: BigNumber | undefined;
    const roundedCost = this.cost.decimalPlaces(
      ORDERNET_CALCULATION_DECIMAL_PLACES,
      BigNumber.ROUND_HALF_UP
    );
    if (this.inbound.isGreaterThan(0)) {
      commission = BigNumber.max(roundedCost.minus(this.inbound), ZERO);
    } else if (this.outbound.isGreaterThan(0)) {
      commission = BigNumber.max(this.outbound.minus(roundedCost), ZERO);
    }

    // fallback to transaction line commission
    return commission?.isGreaterThan(0) ? commission : this.commission || ZERO;
  }

  get almostUniqueIdentifier(): string {
    return `${formatISODateString(this.date)}-${this.type}-${this.quantity}-${
      this.price
    }-${this.notes}-${this.balance}`.replace(/[/\\]/g, "_");
  }

  get hash(): string {
    return crypto
      .createHash("md5")
      .update(this.almostUniqueIdentifier)
      .digest("hex");
  }

  offsetsTransaction({
    date,
    type,
    notes,
    price,
    quantity,
    symbol,
  }: FileTransaction): boolean {
    return (
      date.valueOf() === this.date.valueOf() &&
      type === this.type &&
      (notes === this.notes ||
        [notes, this.notes].includes("ביטול") ||
        symbol === this.symbol) &&
      price.eq(this.price) &&
      !quantity.isZero() &&
      quantity.negated().eq(this.quantity)
    );
  }

  toString() {
    return `${formatLocaleDateString(this.date)} - [${this.type}] ${
      this.notes
    } (cost: ${this.cost.toString()})`;
  }
}
