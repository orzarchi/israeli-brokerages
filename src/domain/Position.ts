import BigNumber from "bignumber.js";
import { ClosingLotRequest, PositionLot } from "./PositionLot";
import { Currency, ExchangeRateRequest } from "../common/types";
import { AverageCostPerShare } from "./AverageCostPerShare";
import assert from "assert";
import {
  ACCOUNT_CURRENCY,
  ONE,
  ORDERNET_CALCULATION_DECIMAL_PLACES,
  ZERO,
} from "./consts";
import { OrderSide, OrderSideUtils, PositionSide } from "./enums";
import { formatISODateString } from "../common/formatting";
import { MarketInfoCompletions, SellSimulation } from "./types";
import { isEmptyNumberOrZero, sumBigNumbers } from "./utils";
import _ from "lodash";
import { SecurityMinimalIdentifier } from "../common/securities";

export type CachedQuote = { timestamp: Date; price: BigNumber };

export type PositionIdentifierHints = {
  isin?: string;
  ordernetSymbol?: string;
};

export default class Position {
  symbol: string;
  quantity: BigNumber;
  trades: PositionLot[] = [];
  currency: Currency;
  side: PositionSide;
  latestQuote?: CachedQuote;
  averageCostPerShare: AverageCostPerShare;
  commissionTaken: BigNumber = ZERO;
  name?: string;
  isTransferred = false;
  isOption = false;
  alternativeSymbols: string[] = [];
  timestamp: Date;
  exchange?: string;
  isin?: string;
  ordernetSymbol?: string;

  constructor({
    side,
    symbol,
    quantity,
    averagePrice,
    currency,
    quote,
    name,
    isOption,
    timestamp,
    exchange,
    isin,
    ordernetSymbol,
  }: {
    side: PositionSide;
    symbol: string;
    quantity: BigNumber;
    averagePrice: BigNumber;
    currency: Currency;
    quote?: CachedQuote;
    name?: string;
    isOption?: boolean;
    timestamp: Date;
    exchange?: string;
    isin?: string;
    ordernetSymbol?: string;
  }) {
    this.side = side;
    this.symbol = symbol;
    this.quantity = quantity;
    this.currency = currency;
    this.averageCostPerShare = new AverageCostPerShare(averagePrice);
    this.latestQuote = quote;
    this.name = name ?? undefined;
    this.isOption = isOption ?? false;
    this.timestamp = timestamp;
    this.exchange = exchange ?? undefined;
    this.isin = isin ?? undefined;
    this.ordernetSymbol = ordernetSymbol ?? undefined;
  }

  get id(): SecurityMinimalIdentifier {
    return new SecurityMinimalIdentifier(
      _.pick(this, "isin", "symbol", "exchange", "currency")
    );
  }

  clone() {
    const position = new Position({
      side: this.side,
      symbol: this.symbol,
      quantity: this.quantity,
      averagePrice: this.averageCostPerShare.averagePrice,
      currency: this.currency,
      quote: this.latestQuote,
      name: this.name,
      isOption: this.isOption,
      timestamp: this.timestamp,
      exchange: this.exchange,
      isin: this.isin,
      ordernetSymbol: this.ordernetSymbol,
    });

    position.trades = this.trades.map((x) => x.clone());
    if (this.isTransferred) {
      position.markAsTransferred();
    }
    position.alternativeSymbols = this.alternativeSymbols;
    position.commissionTaken = this.commissionTaken;
    return position;
  }

  matches(id: SecurityMinimalIdentifier): boolean;
  matches(symbol: string, identifiers?: PositionIdentifierHints): boolean;
  matches(
    symbol: string | SecurityMinimalIdentifier,
    { isin, ordernetSymbol }: PositionIdentifierHints = {}
  ): boolean {
    if (!_.isString(symbol)) {
      return this.id.isEqual(symbol);
    }

    if (this.isin && isin && this.isin === isin) {
      return true;
    }
    if (
      this.ordernetSymbol &&
      ordernetSymbol &&
      this.ordernetSymbol === ordernetSymbol
    ) {
      return true;
    }
    return this.symbol === symbol || this.alternativeSymbols.includes(symbol);
  }

  updateQuote(quote: CachedQuote) {
    this.latestQuote = quote;
  }

  tryUpdateSymbol(symbol: string, newIsin?: string) {
    if (this.currency !== ACCOUNT_CURRENCY && this.symbol !== symbol) {
      this.alternativeSymbols.push(this.symbol);
      this.symbol = symbol;
      this.isin = newIsin || this.isin;
    }
  }

  tryUpdateExchange(exchange?: string) {
    this.exchange ||= exchange;
  }

  resetAveragePriceAfterAdjustment(oldCost: BigNumber) {
    if (this.quantity.gt(0)) {
      this.averageCostPerShare = new AverageCostPerShare(
        oldCost.dividedBy(this.quantity)
      );
    }
  }

  increase(tradeQuantity: BigNumber, price: BigNumber) {
    this.averageCostPerShare = this.averageCostPerShare.addIncreasingExecution(
      this.quantity,
      tradeQuantity,
      price
    );

    this.quantity = this.quantity.plus(tradeQuantity);
  }

  decrease(quantity: BigNumber) {
    // assert(
    //   this.quantity.comparedTo(quantity) >= 0,
    //   `Can't decrease position ${
    //     this.symbol
    //   } below 0 (${this.quantity.toString()}-${quantity.toString()})`
    // );
    this.quantity = this.quantity.minus(quantity);
  }

  markAsTransferred() {
    this.isTransferred = true;
  }

  get isShort() {
    return this.side === PositionSide.SHORT;
  }

  get isLong() {
    return this.side === PositionSide.LONG;
  }

  get cost() {
    // ordernet adds the commission to the cost column in local securities
    return this.quantity
      .multipliedBy(this.averageCostPerShare.averagePrice)
      .plus(this.commissionTaken);
  }

  get missingExchangeRates(): ExchangeRateRequest[] {
    return this.trades
      .filter(
        (x) =>
          isEmptyNumberOrZero(x.exchangeRate) && x.currency !== ACCOUNT_CURRENCY
      )
      .map((x) => ({ currency: x.currency, date: x.timestamp }));
  }

  getCostInAccountCurrencyWithCompletions(completions?: MarketInfoCompletions) {
    if (this.currency === ACCOUNT_CURRENCY) {
      return this.cost;
    }
    const positionLotsWithCompletedRates =
      this.getPositionLotsWithCompletions(completions);

    const newPosition = this.clone();
    newPosition.trades = positionLotsWithCompletedRates;
    return newPosition.costInAccountCurrency;
  }

  private getPositionLotsWithCompletions(completions?: MarketInfoCompletions) {
    if (_.isEmpty(completions)) {
      return this.trades;
    }

    return this.trades.map((trade) => {
      let newTrade = trade;
      const currencyCompletions = completions?.rates?.filter(
        (x) => x.symbol === trade.currency
      );

      if (
        currencyCompletions?.length &&
        isEmptyNumberOrZero(trade.exchangeRate)
      ) {
        const matchedCompletion = currencyCompletions.find(
          (x) =>
            formatISODateString(x.timestamp) ===
            formatISODateString(trade.timestamp)
        );
        if (matchedCompletion) {
          newTrade = trade.clone({ exchangeRate: matchedCompletion.rate });
        }
      }

      const quoteCompletions = completions?.quotes?.filter(
        (x) => x.symbol === this.symbol
      );

      if (
        quoteCompletions?.length &&
        isEmptyNumberOrZero(trade.costInAccountCurrency)
      ) {
        const matchedCompletion = quoteCompletions.find(
          (x) =>
            formatISODateString(x.timestamp) ===
            formatISODateString(trade.timestamp)
        );
        if (matchedCompletion) {
          newTrade = newTrade.clone({ price: matchedCompletion.amount.amount });
        }
      }

      return newTrade;
    });
  }

  get costInAccountCurrency() {
    if (this.currency === ACCOUNT_CURRENCY) {
      return this.cost;
    }

    const increasingTrades = this.trades.filter(
      (x) => OrderSideUtils.toPositionSide(x.side) === this.side
    );
    const totalQuantity = sumBigNumbers(
      ...increasingTrades.map((x) => x.quantity)
    );
    const totalCost = sumBigNumbers(
      ...increasingTrades.map((x) =>
        x.costInAccountCurrency.decimalPlaces(
          ORDERNET_CALCULATION_DECIMAL_PLACES,
          BigNumber.ROUND_HALF_UP
        )
      )
    );
    if (totalCost.isZero()) {
      return totalCost;
    }

    return totalCost.dividedBy(totalQuantity).multipliedBy(this.quantity);
  }

  // get fifoCost() {
  //   if (this.currency === ACCOUNT_CURRENCY) {
  //     return this.cost;
  //   }
  //   const openLots = this.getOpenLots();
  //
  //   return BigNumber.sum(
  //     ...openLots.map((x) =>
  //       x.price
  //         .multipliedBy(x.quantity)
  //         .decimalPlaces(ORDERNET_CALCULATION_DECIMAL_PLACES, BigNumber.ROUND_HALF_DOWN)
  //     )
  //   );
  // }

  getOpenLots(
    closingLot: ClosingLotRequest,
    completions?: MarketInfoCompletions
  ): PositionLot[] {
    const openLots: PositionLot[] = [];

    const allLots = this.getPositionLotsWithCompletions(completions);

    const knownOpeningLots = _.compact(
      allLots.map((x) => x.matchClosingLot(closingLot))
    );

    if (knownOpeningLots.length) {
      return knownOpeningLots;
    }

    // FIFO

    for (const trade of allLots) {
      if (OrderSideUtils.toPositionSide(trade.side) === this.side) {
        openLots.push(trade.clone());
      } else {
        let quantityLeftToCancelOut = trade.quantity;
        while (openLots.length > 0) {
          const comparison = quantityLeftToCancelOut.comparedTo(0);
          if (comparison === null || comparison <= 0) {
            break;
          }
          const executionCost = openLots[0];
          if (!executionCost) {
            break;
          }
          const cancelOut = BigNumber.min(
            executionCost.quantity,
            quantityLeftToCancelOut
          );
          quantityLeftToCancelOut = quantityLeftToCancelOut.minus(cancelOut);
          if (executionCost.quantity.eq(cancelOut)) {
            openLots.shift();
          } else {
            executionCost.quantity = executionCost.quantity.minus(cancelOut);
          }
        }

        assert(
          quantityLeftToCancelOut.isZero(),
          "Failed to find matching trades for cost calculation"
        );
      }
    }

    return openLots;
  }

  pnl(quote: BigNumber) {
    return this.marketValue(quote).minus(this.cost);
  }

  marketValue(quote: BigNumber) {
    return quote.multipliedBy(this.quantity);
  }

  isInSameSide(orderSide: OrderSide) {
    return this.isLong
      ? orderSide === OrderSide.BUY
      : orderSide === OrderSide.SELL;
  }

  toJSON() {
    return {
      name: this.name,
      currency: this.currency,
      cost: this.costInAccountCurrency
        .decimalPlaces(
          ORDERNET_CALCULATION_DECIMAL_PLACES,
          BigNumber.ROUND_HALF_DOWN
        )
        .toJSON(),
      side: this.side,
      quantity: this.quantity.toJSON(),
      symbol: this.symbol,
      averageCostPerShare: this.averageCostPerShare.toJSON(),
      alternativeSymbols: this.alternativeSymbols,
      exchange: this.exchange,
      // isin: this.isin,
    };
  }

  public recordTrade(
    timestamp: Date,
    side: OrderSide,
    quantity: BigNumber,
    price: BigNumber
  ) {
    const trade = new PositionLot(
      timestamp,
      this.currency,
      side,
      this.symbol,
      quantity,
      price
    );
    this.trades.push(trade);
    return trade;
  }

  recordPurchaseCommission(cost: BigNumber) {
    this.commissionTaken = this.commissionTaken.plus(cost);
  }

  public setName(name: string) {
    this.name = name;
  }

  public setOrdernetSymbol(ordernetSymbol: string) {
    if (ordernetSymbol) {
      this.ordernetSymbol = ordernetSymbol;
    }
  }

  simulateSell(
    closingLot: ClosingLotRequest,
    completions?: MarketInfoCompletions
  ): SellSimulation {
    const { closingTradeQuantity } = closingLot;
    assert(
      closingTradeQuantity.lte(this.quantity),
      `Not enough shares to sell for ${this.symbol}`
    );

    const openLots = this.getOpenLots(closingLot, completions);

    assert(
      openLots.every(
        (x) => this.currency === ACCOUNT_CURRENCY || !!x.exchangeRate
      ),
      `Missing exchange rate for selling ${this.name}`
    );

    const requiredLots: PositionLot[] = [];
    let quantityReached = ZERO;
    const remainingLotQuantities = openLots.map((lot) => lot.quantity);

    for (let i = 0; i < openLots.length; i++) {
      const openLot = openLots[i];
      const lotRemainingQuantity = remainingLotQuantities[i];
      const quantityRequiredFromLot = BigNumber.min(
        lotRemainingQuantity,
        closingTradeQuantity.minus(quantityReached)
      );

      if (quantityRequiredFromLot.isZero()) {
        break;
      }

      remainingLotQuantities[i] = remainingLotQuantities[i].minus(
        quantityRequiredFromLot
      );
      requiredLots.push(openLot);
      quantityReached = quantityReached.plus(quantityRequiredFromLot);
    }

    // Shouldn't happen
    assert(
      quantityReached.eq(closingTradeQuantity),
      "Not enough shares to sell"
    );

    return {
      closedLots: requiredLots.map((lot, i) => ({
        quantity: lot.quantity.minus(remainingLotQuantities[i]),
        openDate: lot.timestamp,
        openExchangeRate: lot.exchangeRate || ONE,
        price: lot.price,
      })),
    };
  }
}
