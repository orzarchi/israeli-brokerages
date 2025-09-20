import BigNumber from "bignumber.js";

export default class PurchaseRight {
  constructor(public symbol: string, public quantity: BigNumber) {}

  expire(quantity: BigNumber) {
    this.quantity = this.quantity.minus(quantity);
  }

  increase(quantity: BigNumber) {
    this.quantity = this.quantity.plus(quantity);
  }
}
