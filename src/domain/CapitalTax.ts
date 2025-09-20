import CommitmentPosition from "./CommitmentPosition";
import { ACCOUNT_CURRENCY, ZERO } from "./consts";
import BigNumber from "bignumber.js";

export default class CapitalTax {
  private debt: CommitmentPosition;
  private benefit = ZERO;

  constructor() {
    this.debt = new CommitmentPosition("--TAX--", ACCOUNT_CURRENCY, ZERO, ZERO);
  }

  clone() {
    const capitalTax = new CapitalTax();
    capitalTax.debt = this.debt.clone();
    capitalTax.benefit = this.benefit;
    return capitalTax;
  }

  payTax(amount: BigNumber) {
    const benefitUsed = BigNumber.min(this.benefit, amount);
    this.benefit = this.benefit.minus(benefitUsed);
    this.debt.payDebt(amount.minus(benefitUsed));
  }

  addBenefit(amount: BigNumber) {
    this.benefit = this.benefit.plus(amount);
  }

  resetBenefit() {
    this.benefit = ZERO;
  }

  addTax(amount: BigNumber) {
    this.debt.addDebt(amount);
  }

  get tax() {
    return BigNumber.max(this.debt.cost.minus(this.benefit), 0);
  }
}
