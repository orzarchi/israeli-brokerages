import { Currency } from "../common/types";
import BigNumber from "bignumber.js";
import { PositionSide } from "./enums";

export default class CommitmentPosition {
  currency: Currency;
  side: PositionSide;
  symbol: string;
  cost: BigNumber;
  exchangeRate: BigNumber;
  exchange?: string;

  constructor(
    symbol: string,
    currency: Currency,
    cost: BigNumber,
    exchangeRate: BigNumber
  ) {
    this.symbol = symbol;
    this.exchangeRate = exchangeRate;
    this.cost = cost;
    this.currency = currency;
    // Not sure if relevant for shorts
    this.side = PositionSide.LONG;
  }

  payDebt(amount: BigNumber) {
    this.cost = this.cost.minus(amount);
  }

  addDebt(amount: BigNumber) {
    this.cost = this.cost.plus(amount);
  }

  clone() {
    const commitmentPosition = new CommitmentPosition(
      this.symbol,
      this.currency,
      this.cost,
      this.exchangeRate
    );
    commitmentPosition.exchange = this.exchange;
    return commitmentPosition;
  }

  toJSON() {
    return {
      currency: this.currency,
      side: this.side,
      symbol: this.symbol,
      cost: this.cost.toJSON(),
      exchangeRate: this.exchangeRate.toJSON(),
    };
  }

  tryRecordExchange(exchange?: string) {
    this.exchange ||= exchange;
  }
}
