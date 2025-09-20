import BigNumber from "bignumber.js";
import { ORDERNET_CALCULATION_DECIMAL_PLACES, ZERO } from "./consts";

export class AverageCostPerShare {
  readonly averagePrice: BigNumber;

  constructor(averagePrice: BigNumber = ZERO) {
    this.averagePrice = averagePrice;
  }

  addIncreasingExecution(
    quantityBeforeExecution: BigNumber,
    quantity: BigNumber,
    price: BigNumber
  ) {
    if (quantity.isZero() || price.isZero()) {
      return this;
    }

    const newFinalQuantity = quantityBeforeExecution.plus(quantity);
    if (newFinalQuantity.isZero()) {
      return new AverageCostPerShare();
    }

    // Previous quantity was negative
    if (newFinalQuantity.isLessThan(quantity)) {
      return new AverageCostPerShare(price);
    }

    const weightedAverage = this.calculateWeightedAverage(
      quantity,
      price,
      quantityBeforeExecution
    );

    return new AverageCostPerShare(weightedAverage);
  }

  private calculateWeightedAverage(
    quantity: BigNumber,
    price: BigNumber,
    quantityBeforeExecution: BigNumber
  ) {
    const oldTotalCost = this.averagePrice.multipliedBy(
      quantityBeforeExecution
    );

    const newCost = quantity.multipliedBy(price);
    const newTotalCost = oldTotalCost.plus(newCost);
    const newTotalQuantity = quantity.plus(quantityBeforeExecution);

    return newTotalCost.dividedBy(newTotalQuantity);
  }

  toJSON() {
    return this.averagePrice
      .decimalPlaces(
        ORDERNET_CALCULATION_DECIMAL_PLACES,
        BigNumber.ROUND_HALF_DOWN
      )
      .toString();
  }
}
