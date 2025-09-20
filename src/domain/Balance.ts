import BigNumber from "bignumber.js";
import { ORDERNET_CALCULATION_DECIMAL_PLACES, ZERO } from "./consts";

export default class Balance {
  private amount: BigNumber;

  constructor(amount: BigNumber = ZERO) {
    this.amount = amount;
  }

  increase(cost: BigNumber) {
    this.amount = this.amount.plus(cost);
    this.amount = this.amount.decimalPlaces(
      ORDERNET_CALCULATION_DECIMAL_PLACES,
      BigNumber.ROUND_HALF_DOWN
    );
  }

  decrease(cost: BigNumber) {
    this.amount = this.amount.minus(cost);
    this.amount = this.amount.decimalPlaces(
      ORDERNET_CALCULATION_DECIMAL_PLACES,
      BigNumber.ROUND_HALF_DOWN
    );
  }

  get() {
    return this.amount;
  }

  toJSON() {
    return this.amount;
  }

  reset() {
    this.amount = ZERO;
  }
}
