import BigNumber from "bignumber.js";
import { Currency } from "../common/types";
import {
  ACCOUNT_CURRENCY,
  ORDERNET_CALCULATION_DECIMAL_PLACES,
  ZERO,
} from "./consts";
import { OrderSide } from "./enums";
import { isEmptyNumberOrZero } from "./utils";
import { isEqual } from "date-fns";

export interface ClosingLot {
  timestamp: Date;
  closingTradeQuantity: BigNumber;
  quantityBeingReduced: BigNumber;
  price: BigNumber;
}

export type ClosingLotRequest = Omit<ClosingLot, "quantityBeingReduced">;

export class PositionLot {
  exchangeRate?: BigNumber;
  private futureClosingLots: ClosingLot[] = [];

  constructor(
    public timestamp: Date,
    public currency: Currency,
    public side: OrderSide,
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber
  ) {}

  get displayCost() {
    return this.cost.decimalPlaces(
      ORDERNET_CALCULATION_DECIMAL_PLACES,
      BigNumber.ROUND_HALF_UP
    );
  }

  get cost() {
    return this.quantity.multipliedBy(this.price);
  }

  clone({
    exchangeRate,
    price,
    quantity,
  }: {
    exchangeRate?: BigNumber;
    price?: BigNumber;
    quantity?: BigNumber;
  } = {}) {
    const newTrade = new PositionLot(
      this.timestamp,
      this.currency,
      this.side,
      this.symbol,
      quantity || this.quantity,
      price || this.price
    );

    newTrade.exchangeRate = isEmptyNumberOrZero(this.exchangeRate)
      ? exchangeRate
      : this.exchangeRate;

    newTrade.futureClosingLots = [...this.futureClosingLots];
    return newTrade;
  }

  associateWithFutureClosingLot(closingLotUniqueIdentifier: ClosingLot) {
    this.futureClosingLots.push(closingLotUniqueIdentifier);
  }

  get costInAccountCurrency() {
    return this.quantity.multipliedBy(this.priceInAccountCurrency);
  }

  get priceInAccountCurrency() {
    if (this.currency === ACCOUNT_CURRENCY) {
      return this.price;
    }

    if (this.price.eq(ZERO)) {
      return ZERO;
    }

    if (!this.exchangeRate) {
      throw new Error("Missing exchange rate");
    }

    return this.price.multipliedBy(this.exchangeRate);
  }

  setExchangeRate(exchangeRate: BigNumber) {
    this.exchangeRate = exchangeRate;
  }

  matchClosingLot(potentialClosingLot: ClosingLotRequest): PositionLot | null {
    const closingLot = this.futureClosingLots.find(
      (closingLot) =>
        closingLot.price.eq(potentialClosingLot.price) &&
        closingLot.closingTradeQuantity.eq(
          potentialClosingLot.closingTradeQuantity
        ) &&
        isEqual(closingLot.timestamp, potentialClosingLot.timestamp)
    );

    if (!closingLot) {
      return null;
    }

    return this.clone({ quantity: closingLot.quantityBeingReduced });
  }
}
