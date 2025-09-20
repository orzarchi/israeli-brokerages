import { Currency } from "../common/types";
import CommitmentPosition from "./CommitmentPosition";
import Balance from "./Balance";
import BigNumber from "bignumber.js";
import { ORDERNET_CALCULATION_DECIMAL_PLACES, ZERO } from "./consts";
import { AverageCostPerShare } from "./AverageCostPerShare";
import assert from "assert";

export default class ForeignAssetPortfolio {
  currency: Currency;
  positionFunds: CommitmentPosition[] = [];
  clearedBalance = new Balance();
  exchangeRate = new AverageCostPerShare(ZERO);
  unpaidCommissions: BigNumber = ZERO;

  constructor(currency: Currency) {
    this.currency = currency;
  }

  clone() {
    const portfolio = new ForeignAssetPortfolio(this.currency);
    portfolio.positionFunds = this.positionFunds.map((x) => x.clone());
    portfolio.clearedBalance = new Balance(this.clearedBalance.get());
    portfolio.exchangeRate = new AverageCostPerShare(
      this.exchangeRate.averagePrice
    );
    portfolio.unpaidCommissions = this.unpaidCommissions;
    return portfolio;
  }

  private getPositionFunds(symbol: string) {
    return this.positionFunds.find((x) => x.symbol === symbol);
  }

  private getOrCreatePositionCommitment(
    symbol: string,
    exchangeRate: BigNumber
  ) {
    let positionCommitment = this.getPositionFunds(symbol);
    if (!positionCommitment) {
      positionCommitment = new CommitmentPosition(
        symbol,
        this.currency,
        ZERO,
        exchangeRate
      );
      this.positionFunds.push(positionCommitment);
      return positionCommitment;
    }
    return positionCommitment;
  }

  public decreasePositionCommitment(
    symbol: string,
    cost: BigNumber,
    exchangeRate: BigNumber
  ) {
    const positionCommitment = this.getOrCreatePositionCommitment(
      symbol,
      exchangeRate
    );

    positionCommitment.payDebt(cost);
    if (positionCommitment.cost.isZero()) {
      this.positionFunds.splice(
        this.positionFunds.indexOf(positionCommitment),
        1
      );
    }

    return positionCommitment;
  }

  public increasePositionCommitment(
    symbol: string,
    cost: BigNumber,
    exchangeRate: BigNumber
  ): CommitmentPosition {
    const positionCommitment = this.getOrCreatePositionCommitment(
      symbol,
      exchangeRate
    );

    positionCommitment.addDebt(cost);

    if (positionCommitment.cost.isZero()) {
      this.positionFunds.splice(
        this.positionFunds.indexOf(positionCommitment),
        1
      );
    }

    return positionCommitment;
  }

  private tryToPayCommissions() {
    const clearedBalance = this.clearedBalance.get();
    const comparison = clearedBalance.comparedTo(this.unpaidCommissions);
    if (
      !this.unpaidCommissions.isZero() &&
      comparison !== null &&
      comparison >= 0
    ) {
      this.clearedBalance.decrease(this.unpaidCommissions);
      this.unpaidCommissions = ZERO;
    }
  }

  get totalDebt() {
    const unpaidPositions =
      this.positionFunds.length > 0
        ? BigNumber.sum(...this.positionFunds.map((x) => x.cost))
        : ZERO;
    return unpaidPositions.plus(this.unpaidCommissions);
  }

  get balance() {
    return this.clearedBalance.get().minus(this.totalDebt);
  }

  addCommission(quantity: BigNumber) {
    this.unpaidCommissions = this.unpaidCommissions.plus(quantity);
    this.tryToPayCommissions();
  }

  increaseBalance(amount: BigNumber, exchangeRate: BigNumber) {
    assert(amount.isPositive(), "Increasing cash with negative amount");
    assert(
      exchangeRate.isPositive(),
      "Increasing cash with missing or negative exchange rate"
    );

    this.exchangeRate = this.exchangeRate.addIncreasingExecution(
      this.clearedBalance.get(),
      amount,
      exchangeRate
    );
    this.clearedBalance.increase(amount);
    this.tryToPayCommissions();
  }

  decreaseBalance(amount: BigNumber) {
    this.clearedBalance.decrease(amount);
  }

  get cost() {
    return this.exchangeRate.averagePrice
      .multipliedBy(this.balance)
      .decimalPlaces(
        ORDERNET_CALCULATION_DECIMAL_PLACES,
        BigNumber.ROUND_HALF_DOWN
      );
  }

  toJSON() {
    return {
      unpaidPositions: this.positionFunds.map((x) => x.toJSON()),
      balance: this.balance.toJSON(),
      cost: this.cost.toJSON(),
      totalDebt: this.totalDebt.toJSON(),
      unpaidCommissions: this.unpaidCommissions.toJSON(),
      currency: this.currency,
    };
  }
}
