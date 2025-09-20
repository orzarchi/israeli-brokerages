import assert from "assert";
import BigNumber from "bignumber.js";

import {
  BaseEvent,
  BondMaturedEvent,
  BondPartiallyMaturedEvent,
  BrokerManagementFeePaidEvent,
  CapitalTaxBenefitIncreasedEvent,
  CapitalTaxBenefitResetEvent,
  CapitalTaxPaidEvent,
  CashAdjustedEvent,
  CashEvent,
  CashReceived,
  CommissionRefundedEvent,
  CommissionTakenEvent,
  DepositEvent,
  DividendOrInterestTaxCalculated,
  DividendReceivedEvent,
  DividendTaxPaidEvent,
  FeePaidEvent,
  ForeignCurrencyPurchasedEvent,
  ForeignCurrencySoldEvent,
  ForeignOptionsTradedEvent,
  ForeignSharesProfitMovedEvent,
  ForeignSharesTradePaidEvent,
  ForeignTradeCostCommittedEvent,
  FutureClosingTradeAssociated,
  InterestAccruedEvent,
  OptionsPurchasedEvent,
  OptionsRedeemedEvent,
  OptionsSoldEvent,
  PositionOrRightsExpiredEvent,
  ReverseSplitByQuantityEvent,
  ReverseSplitEvent,
  RightsIssuedEvent,
  RightsPurchasedEvent,
  RightsRedeemedEvent,
  RightsSoldEvent,
  SharesDepositedEvent,
  SharesGrantedEvent,
  SharesTradedEvent,
  SharesWithdrawnEvent,
  SplitByQuantityEvent,
  SplitEvent,
  StockDepositedInKindEvent,
  StockForciblySoldEvent,
  SymbolChangedEvent,
  SymbolChangeSharePositionDecreaseEvent,
  SymbolChangeSharePositionIncreaseEvent,
  TaxCommitmentDecreasedEvent,
  TaxCommitmentIncreasedEvent,
  TaxReturnReceivedEvent,
  WithdrawEvent,
  ForeignFuturesTradedEvent,
  OverdraftInterestCollectedEvent,
  BalanceInterestAccruedEvent,
  ForeignSharesTradeFundReceived,
} from "./events";
import {
  ACCOUNT_CURRENCY,
  ONE,
  ORDERNET_CALCULATION_DECIMAL_PLACES,
  ZERO,
} from "./consts";
import { Currency, ExchangeRateRequest, QuoteRequest } from "../common/types";
import Position, { PositionIdentifierHints } from "./Position";
import Balance from "./Balance";
import ForeignAssetPortfolio from "./ForeignAssetPortfolio";
import PurchaseRight from "./PurchaseRight";
import _ from "lodash";
import { ERROR_CODES, OrderSide, PositionSide } from "./enums";
import CapitalTax from "./CapitalTax";
import { MarketInfoCompletions, PositionTimeline } from "./types";
import { IntegrityError } from "./exceptions";
import { areNumbersClose, isEmptyNumberOrZero, sumBigNumbers } from "./utils";
import { PositionLot } from "./PositionLot";
import CommitmentPosition from "./CommitmentPosition";
import { isSameDay } from "date-fns";
import { SecurityMinimalIdentifier } from "../common/securities";

export default class Portfolio {
  capitalTax = new CapitalTax();
  positions: Position[] = [];
  foreignAssets: ForeignAssetPortfolio[] = [];
  balance = new Balance();
  purchaseRights: PurchaseRight[] = [];
  version = 0;
  private currentEvent!: BaseEvent;
  private shareWithdrawals: Array<{
    timestamp: Date;
    symbol: string;
    currency: Currency;
  }> = [];
  private oldPositions: Record<string, { end: Date; position: Position }[]> =
    {};

  clone() {
    const portfolio = new Portfolio();
    portfolio.positions = this.positions.map((x) => x.clone());
    portfolio.foreignAssets = this.foreignAssets.map((x) => x.clone());
    portfolio.balance = new Balance(this.balance.get());
    portfolio.capitalTax = this.capitalTax.clone();
    portfolio.shareWithdrawals = [...this.shareWithdrawals];
    portfolio.oldPositions = _.mapValues(
      this.oldPositions,
      (positionInstance) =>
        positionInstance.map((x) => ({
          ...x,
          position: x.position.clone(),
        }))
    );
    return portfolio;
  }

  ensurePosition(
    symbol: string,
    side?: PositionSide,
    positionIdentifierHints?: PositionIdentifierHints
  ): Position {
    const position = this.getPosition(symbol, side, positionIdentifierHints);
    if (!position) {
      throw new IntegrityError(
        `No position exists with symbol ${symbol} and side ${side}. Current positions ${this.positions.map(
          (x) => x.symbol
        )}`,
        ERROR_CODES.MISSING_POSITION,
        symbol
      );
    }
    return position;
  }

  private assert(
    condition: unknown,
    errorMessage: string,
    errorCode: ERROR_CODES,
    errorCodeArgument?: string
  ): asserts condition {
    const passes = Boolean(condition);
    if (!passes) {
      throw new IntegrityError(errorMessage, errorCode, errorCodeArgument);
    }
  }

  private ensureRight(symbol: string, quantity: BigNumber): PurchaseRight {
    let right = this.purchaseRights.find((x) => x.symbol === symbol);
    if (!right) {
      right = this.purchaseRights.find(
        (x) =>
          x.quantity.decimalPlaces(0, BigNumber.ROUND_FLOOR) ===
          quantity.decimalPlaces(0, BigNumber.ROUND_FLOOR)
      );
    }
    if (!right) {
      throw new IntegrityError(
        `No right exists with symbol ${symbol}`,
        ERROR_CODES.MISSING_RIGHT,
        symbol
      );
    }
    return right;
  }

  private expireRights(right: PurchaseRight, quantity: BigNumber) {
    right.expire(quantity);
    if (right.quantity.isZero()) {
      this.purchaseRights.splice(this.purchaseRights.indexOf(right), 1);
    }
  }

  private getOrCreateRight(symbol: string) {
    let right = this.purchaseRights.find((x) => x.symbol === symbol);
    if (!right) {
      right = new PurchaseRight(symbol, ZERO);
      this.purchaseRights.push(right);
    }

    return right;
  }

  getPosition(
    positionId: SecurityMinimalIdentifier,
    side?: PositionSide
  ): Position | undefined;
  getPosition(
    symbol: string,
    side?: PositionSide,
    positionIdentifierHints?: PositionIdentifierHints
  ): Position | undefined;
  getPosition(
    symbol: string | SecurityMinimalIdentifier,
    side?: PositionSide,
    positionIdentifierHints: PositionIdentifierHints = {}
  ): Position | undefined {
    return this.positions.find(
      (x) =>
        x.matches(symbol as string, positionIdentifierHints) &&
        (!side || x.side === side)
    );
  }

  private getOrCreatePosition(
    symbol: string,
    side: PositionSide,
    currency: Currency,
    price?: BigNumber,
    isOption?: boolean,
    exchange?: string,
    positionIdentifierHints: PositionIdentifierHints = {}
  ) {
    let position = this.getPosition(symbol, side, positionIdentifierHints);
    if (!position) {
      position = new Position({
        side,
        symbol,
        quantity: ZERO,
        averagePrice: ZERO,
        currency,
        quote: price
          ? { price, timestamp: this.currentEvent.timestamp }
          : undefined,
        name: undefined,
        isOption,
        timestamp: this.currentEvent.timestamp,
        exchange,
        isin: positionIdentifierHints.isin,
        ordernetSymbol: positionIdentifierHints.ordernetSymbol,
      });
      this.positions.push(position);
    }

    return position;
  }

  private removePosition(position: Position) {
    this.positions.splice(this.positions.indexOf(position), 1);

    this.oldPositions[position.symbol] = [
      ...(this.oldPositions[position.symbol] || []),
      {
        position,
        end: this.currentEvent.timestamp,
      },
    ];
  }

  private getForeignAssets(currency: Currency) {
    let foreignPortfolio = this.foreignAssets.find(
      (x) => x.currency === currency
    );
    if (!foreignPortfolio) {
      foreignPortfolio = new ForeignAssetPortfolio(currency);
      this.foreignAssets.push(foreignPortfolio);
    }

    return foreignPortfolio;
  }

  private increasePosition(
    position: Position,
    quantity: BigNumber,
    price: BigNumber
  ) {
    position.increase(quantity, price);
    if (position.quantity.isZero()) {
      this.removePosition(position);
    }
  }

  private decreasePosition(position: Position, quantity: BigNumber) {
    position.decrease(quantity);
    if (position.quantity.isZero()) {
      this.removePosition(position);
    }
  }

  private tradeShares(
    position: Position,
    quantity: BigNumber,
    price: BigNumber,
    orderSide: OrderSide,
    exchangeRate?: BigNumber,
    leverage: BigNumber = ONE
  ) {
    position.updateQuote({ price, timestamp: this.currentEvent.timestamp });
    const cost = quantity
      .multipliedBy(price)
      .multipliedBy(leverage)
      .decimalPlaces(
        ORDERNET_CALCULATION_DECIMAL_PLACES,
        BigNumber.ROUND_HALF_UP
      );
    this.recordTrade(position, orderSide, quantity, price, exchangeRate);

    if (position.isInSameSide(orderSide)) {
      this.increasePosition(position, quantity, price);
      if (position.currency === ACCOUNT_CURRENCY) {
        this.balance.decrease(cost);
      }
    } else {
      this.decreasePosition(position, quantity);
      if (position.currency === ACCOUNT_CURRENCY) {
        this.balance.increase(cost);
      }
    }
  }

  private recordTrade(
    position: Position,
    orderSide: OrderSide,
    quantity: BigNumber,
    price: BigNumber,
    exchangeRate?: BigNumber
  ) {
    const trade = position.recordTrade(
      this.currentEvent.timestamp,
      orderSide,
      quantity,
      price
    );
    if (position.currency === ACCOUNT_CURRENCY) {
      return;
    }

    if (exchangeRate) {
      trade.setExchangeRate(exchangeRate);
    }

    // In foreign securities, we have a commitment position when trading for a few days until settled.
    // Get the temporary exchange rate from that, to be later finalized when the position is settled
    const guessedExchangeRate = this.getForeignAssets(
      position.currency
    )?.positionFunds.find((x) => x.symbol === position.symbol)?.exchangeRate;
    if (guessedExchangeRate) {
      trade.setExchangeRate(guessedExchangeRate);
    }
  }

  private applyDeposit = (event: DepositEvent) => {
    this.increaseCash(event);
  };

  // This event exists only in ordernet v2, and should be merged with SharesTraded when v1 support is dropped
  private applyForeignSharesTradeFundReceived(
    event: ForeignSharesTradeFundReceived
  ) {
    this.increaseCash(event);
  }

  private applyWithdraw = (event: WithdrawEvent) => {
    this.decreaseCash(event);
  };

  private applyCommissionTaken(event: CommissionTakenEvent) {
    if (event.currency === ACCOUNT_CURRENCY) {
      this.balance.decrease(event.amount);
      if (event.isPurchasing) {
        this.getPosition(event.symbol)?.recordPurchaseCommission(event.amount);
      }
    } else {
      const foreignPortfolio = this.getForeignAssets(event.currency);
      foreignPortfolio.addCommission(event.amount);
    }
  }

  private applyCommissionRefunded(event: CommissionRefundedEvent) {
    if (event.currency === ACCOUNT_CURRENCY) {
      this.balance.increase(event.amount);
    } else {
      const foreignPortfolio = this.getForeignAssets(event.currency);
      foreignPortfolio.addCommission(event.amount.negated());
    }
  }

  // This event exists only in ordernet v1, and is the reason why SharesTraded does not reduce the balance in foreign currencies,
  // even though it should - starting from v2
  private applyForeignSharesTradePaid(event: ForeignSharesTradePaidEvent) {
    this.getForeignAssets(event.currency).decreaseBalance(event.cost);
    // In case the position was already created (which sometimes happens before and sometimes happens after this event)
    // Update the exchange rate
    const position = this.getPosition(event.symbol);
    if (position && position.trades.length) {
      const lastTrade = _.last(position.trades);
      if (
        lastTrade &&
        !lastTrade.exchangeRate &&
        lastTrade.displayCost.eq(event.cost) &&
        event.exchangeRate !== undefined
      ) {
        lastTrade.setExchangeRate(event.exchangeRate);
      }
    }
  }

  private applyForeignTradeCostCommitted(
    event: ForeignTradeCostCommittedEvent
  ) {
    const foreignAssetsPortfolio = this.getForeignAssets(event.currency);
    let commitmentPosition: CommitmentPosition;

    if (event.cost.isPositive()) {
      commitmentPosition = foreignAssetsPortfolio.increasePositionCommitment(
        event.symbol,
        event.cost,
        event.exchangeRate
      );
    } else {
      commitmentPosition = foreignAssetsPortfolio.decreasePositionCommitment(
        event.symbol,
        event.cost.negated(),
        event.exchangeRate
      );
    }

    commitmentPosition.tryRecordExchange(event.exchange);
  }

  private applyForeignSharesProfitMoved(event: ForeignSharesProfitMovedEvent) {
    const foreignAssetsPortfolio = this.getForeignAssets(event.currency);
    if (event.amount.isPositive()) {
      foreignAssetsPortfolio.decreasePositionCommitment(
        event.symbol,
        event.amount,
        event.exchangeRate
      );
    } else {
      foreignAssetsPortfolio.increasePositionCommitment(
        event.symbol,
        event.amount.negated(),
        event.exchangeRate
      );
    }
  }

  private applyForeignCurrencyPurchased(event: ForeignCurrencyPurchasedEvent) {
    const mainSymbolToAccountCurrencyRate =
      event.originalCurrency === ACCOUNT_CURRENCY
        ? event.price
        : event.mainSymbolAccountCurrencyRate;

    this.increaseCash({
      amount: event.quantity,
      exchangeRate: mainSymbolToAccountCurrencyRate,
      currency: event.currency,
    });

    const cost = event.price
      .multipliedBy(event.quantity)
      .decimalPlaces(
        ORDERNET_CALCULATION_DECIMAL_PLACES,
        BigNumber.ROUND_HALF_DOWN
      );

    this.decreaseCash({ amount: cost, currency: event.originalCurrency });
  }

  private applyForeignCurrencySold(event: ForeignCurrencySoldEvent) {
    const crossSymbolToAccountCurrencyRate =
      event.currency === ACCOUNT_CURRENCY
        ? ONE.div(event.price)
        : event.crossSymbolAccountCurrencyRate;

    this.decreaseCash({
      amount: event.quantity,
      currency: event.currency,
    });

    const cost = event.price
      .multipliedBy(event.quantity)
      .decimalPlaces(
        ORDERNET_CALCULATION_DECIMAL_PLACES,
        BigNumber.ROUND_HALF_DOWN
      );

    this.increaseCash({
      amount: cost,
      currency: event.originalCurrency,
      exchangeRate: crossSymbolToAccountCurrencyRate,
    });
  }

  private applySharesTraded(event: SharesTradedEvent) {
    let foreignPositionCommitment;
    if (event.currency !== ACCOUNT_CURRENCY) {
      foreignPositionCommitment = this.findForeignPosition(
        event.symbol,
        event.price.multipliedBy(event.quantity)
      );
    }

    const position = this.getOrCreatePosition(
      event.symbol,
      // OrderSideUtils.toPositionSide(event.orderSide),
      PositionSide.LONG,
      foreignPositionCommitment?.currency || event.currency,
      undefined,
      false,
      event.exchange,
      { isin: event.isin }
    );

    // Possible internal ordernet name update
    if (foreignPositionCommitment) {
      position.tryUpdateSymbol(foreignPositionCommitment.symbol);
      position.tryUpdateExchange(foreignPositionCommitment.exchange);
    }

    this.tradeShares(position, event.quantity, event.price, event.orderSide);
  }

  private applyDividendReceived(event: DividendReceivedEvent) {
    this.increaseCash(event);
  }

  private applyDividendTaxPaid(event: DividendTaxPaidEvent) {
    this.decreaseCash(event);
  }

  private applyCapitalTaxPaid(event: CapitalTaxPaidEvent) {
    this.decreaseCash(event);
    this.capitalTax.payTax(event.amount);
  }

  private applyCapitalTaxBenefitReset(event: CapitalTaxBenefitResetEvent) {
    void event;

    this.capitalTax.resetBenefit();
  }

  private applyCapitalTaxBenefitIncreased(
    event: CapitalTaxBenefitIncreasedEvent
  ) {
    this.capitalTax.addBenefit(event.amount);
  }

  private applyTaxReturnReceived(event: TaxReturnReceivedEvent) {
    this.increaseCash(event);
  }

  private applyFeePaid(event: FeePaidEvent) {
    this.decreaseCash(event);
  }

  private applyBrokerManagementFeePaid(event: BrokerManagementFeePaidEvent) {
    this.decreaseCash(event);
  }

  private applyOverdraftInterestCollected(
    event: OverdraftInterestCollectedEvent
  ) {
    this.decreaseCash(event);
  }

  private decreaseCash(event: CashEvent) {
    if (event.currency === ACCOUNT_CURRENCY) {
      this.balance.decrease(event.amount);
    } else {
      const foreignAssetsPortfolio = this.getForeignAssets(event.currency);
      foreignAssetsPortfolio.decreaseBalance(event.amount);
    }
  }

  private increaseCash(
    event: Pick<CashEvent, "amount" | "currency" | "exchangeRate">
  ) {
    if (event.currency === ACCOUNT_CURRENCY) {
      this.balance.increase(event.amount);
    } else {
      const foreignAssetsPortfolio = this.getForeignAssets(event.currency);
      foreignAssetsPortfolio.increaseBalance(
        event.amount,
        event.exchangeRate || ZERO
      );
    }
  }

  private applySharesDeposited(event: SharesDepositedEvent) {
    const position = this.getOrCreatePosition(
      event.symbol,
      event.quantity.isPositive() ? PositionSide.LONG : PositionSide.SHORT,
      event.currency,
      event.averagePricePerShare,
      false,
      event.exchange,
      { isin: event.isin }
    );

    this.increasePosition(position, event.quantity, event.averagePricePerShare);
    if (event.isTransfer) {
      position.markAsTransferred();
    }
    this.recordTrade(
      position,
      OrderSide.BUY,
      event.quantity,
      event.averagePricePerShare,
      event.exchangeRate
    );
  }

  private applySharesWithdrawn(event: SharesWithdrawnEvent) {
    const position = this.ensurePosition(event.symbol);

    this.decreasePosition(position, event.quantity);
    this.shareWithdrawals.push({
      symbol: event.symbol,
      timestamp: event.timestamp,
      currency: event.currency,
    });
  }

  private applySharesGranted(event: SharesGrantedEvent) {
    this.grantShares(event);
  }

  private applySymbolChangeSharePositionDecrease(
    event: SymbolChangeSharePositionDecreaseEvent
  ) {
    assert(event.quantity.isPositive());
    const position = this.ensurePosition(event.symbol, undefined, {
      ordernetSymbol: event.ordernetSymbol,
    });

    if (event.ordernetSymbol) {
      position.setOrdernetSymbol(event.ordernetSymbol);
    }

    this.decreasePosition(position, event.quantity);
  }

  private applySymbolChangeSharePositionIncrease(
    event: SymbolChangeSharePositionIncreaseEvent
  ) {
    // assert(
    //   this.positionsUndergoingCorporateAction.length > 0,
    //   `No positions undergoing corporate action (symbol: ${event.symbol} [${event.timestamp}])`
    // );
    //todo: support multiple corporate actions concurrently
    // const corporateActionPosition = this.positionsUndergoingCorporateAction.find(x=>x.matchesSymbol(event.symbol));

    this.transferShares(event);
  }

  private applySymbolChanged(event: SymbolChangedEvent) {
    const position = this.ensurePosition(event.symbol);
    position.tryUpdateSymbol(event.newSymbol, event.newIsin);
  }

  private applyTaxCommitmentIncreased(event: TaxCommitmentIncreasedEvent) {
    this.capitalTax.addTax(event.amount);
  }

  private applyTaxCommitmentDecreased(event: TaxCommitmentDecreasedEvent) {
    this.capitalTax.payTax(event.amount);
  }

  private applySplit(event: SplitEvent) {
    const position = this.getOrCreatePosition(
      event.symbol,
      PositionSide.LONG,
      ACCOUNT_CURRENCY
    );
    const oldCost = position.cost;
    const quantityIncrease = position.quantity
      .multipliedBy(event.toFactor)
      .minus(position.quantity);
    this.recordTrade(position, OrderSide.BUY, quantityIncrease, ZERO);
    this.increasePosition(position, quantityIncrease, ZERO);
    position.resetAveragePriceAfterAdjustment(oldCost);
  }

  private applyReverseSplit(event: ReverseSplitEvent) {
    const position = this.getOrCreatePosition(
      event.symbol,
      PositionSide.LONG,
      ACCOUNT_CURRENCY
    );
    const oldCost = position.cost;
    const quantitySubtraction = position.quantity.minus(
      position.quantity
        .dividedBy(event.toFactor)
        .decimalPlaces(0, BigNumber.ROUND_HALF_FLOOR)
    );
    this.recordTrade(position, OrderSide.SELL, quantitySubtraction, ZERO);
    this.decreasePosition(position, quantitySubtraction);
    position.resetAveragePriceAfterAdjustment(oldCost);
  }

  private applySplitByQuantity(event: SplitByQuantityEvent) {
    const position = this.getOrCreatePosition(
      event.symbol,
      PositionSide.LONG,
      event.currency
    );
    const oldCost = position.cost;
    this.recordTrade(position, OrderSide.BUY, event.quantityChange, ZERO);
    this.increasePosition(position, event.quantityChange, ZERO);
    position.resetAveragePriceAfterAdjustment(oldCost);
  }

  private applyReverseSplitByQuantity(event: ReverseSplitByQuantityEvent) {
    const position = this.ensurePosition(event.symbol, PositionSide.LONG);
    const oldCost = position.cost;
    this.decreasePosition(position, event.quantityChange.abs());
    this.recordTrade(
      position,
      OrderSide.SELL,
      event.quantityChange.abs(),
      ZERO
    );
    position.resetAveragePriceAfterAdjustment(oldCost);
  }
  private applyBondPartiallyMatured(event: BondPartiallyMaturedEvent) {
    this.increaseCash(event);
    this.decreasePosition(this.ensurePosition(event.symbol), event.quantity);
  }

  private applyBondMatured(event: BondMaturedEvent) {
    assert(event.quantity.isPositive());

    const position = this.ensurePosition(event.symbol);
    this.assert(
      event.quantity.eq(position.quantity),
      "Bond full redemption quantity doesn't make sense",
      ERROR_CODES.BOND_MATURING_QUANTITY_INCORRECT,
      event.symbol
    );
    this.increaseCash({
      amount: event.remainingLoanAmount,
      currency: ACCOUNT_CURRENCY,
    });
    this.decreasePosition(position, event.quantity);
  }

  private applyInterestAccrued(event: InterestAccruedEvent) {
    this.increaseCash(event);
  }

  private applyBalanceInterestAccrued(event: BalanceInterestAccruedEvent) {
    this.increaseCash(event);
  }

  private applyRightsIssued(event: RightsIssuedEvent) {
    const right = this.getOrCreateRight(event.symbol);
    right.increase(event.quantity);
  }

  private applyPositionOrRightsExpired(event: PositionOrRightsExpiredEvent) {
    const position = this.getPosition(event.symbol);
    if (position) {
      this.decreasePosition(position, position.quantity);
      return;
    }

    const purchaseRight = this.getOrCreateRight(event.symbol);
    this.expireRights(purchaseRight, event.quantity);
  }

  private applyRightsSold(event: RightsSoldEvent) {
    const purchaseRight = this.getOrCreateRight(event.symbol);
    this.expireRights(purchaseRight, event.quantity);
    this.balance.increase(event.price.multipliedBy(event.quantity));
  }

  private applyRightsPurchased(event: RightsPurchasedEvent) {
    const rights = this.getOrCreateRight(event.symbol);
    rights.increase(event.quantity);
    this.balance.decrease(event.price.multipliedBy(event.quantity));
  }

  private applyRightsRedeemed(event: RightsRedeemedEvent) {
    this.grantShares({ ...event, currency: ACCOUNT_CURRENCY });
    if (event.price) {
      this.decreaseCash({
        amount: event.price.multipliedBy(event.quantity),
        currency: ACCOUNT_CURRENCY,
      });
    }
  }

  private applyOptionsRedeemed(event: OptionsRedeemedEvent) {
    this.grantShares({ ...event, currency: ACCOUNT_CURRENCY });
    if (event.price) {
      this.decreaseCash({
        amount: event.price.multipliedBy(event.quantity),
        currency: ACCOUNT_CURRENCY,
      });
    }
  }

  private applyCashReceived(event: CashReceived) {
    this.increaseCash(event);
  }

  private applyCashAdjusted(event: CashAdjustedEvent) {
    this.decreaseCash(event);
  }

  private applyOptionsPurchased(event: OptionsPurchasedEvent) {
    const position = this.getOrCreatePosition(
      event.symbol,
      PositionSide.LONG,
      ACCOUNT_CURRENCY,
      event.price,
      true
    );

    this.tradeShares(
      position,
      event.quantity,
      event.price.multipliedBy(100),
      OrderSide.BUY
    );
  }

  private applyOptionsSold(event: OptionsSoldEvent) {
    const position = this.ensurePosition(event.symbol, PositionSide.LONG);

    this.tradeShares(
      position,
      event.quantity.negated(),
      event.price.multipliedBy(100),
      OrderSide.BUY
    );
  }

  private applyForeignOptionsTraded(event: ForeignOptionsTradedEvent) {
    const position = this.getOrCreatePosition(
      event.optionsContract.contractSymbol,
      PositionSide.LONG,
      event.currency,
      event.price,
      true,
      event.exchange,
      { isin: event.isin }
    );

    this.tradeShares(
      position,
      event.quantity,
      event.price,
      event.orderSide,
      event.exchangeRate,
      new BigNumber(100)
    );
  }
  private applyForeignFuturesTraded(event: ForeignFuturesTradedEvent) {
    const position = this.getOrCreatePosition(
      event.symbol,
      PositionSide.LONG,
      event.currency,
      event.price,
      true,
      event.exchange,
      { isin: event.isin }
    );

    position.alternativeSymbols.push(event.symbol.split(" ")[0]);

    this.tradeShares(
      position,
      event.quantity,
      event.price,
      event.orderSide,
      event.exchangeRate,
      event.contractSize
    );
  }

  private applyDividendOrInterestTaxCalculated(
    event: DividendOrInterestTaxCalculated
  ) {
    void event;

    // only used in dividend report
  }

  private applyStockDepositedInKind(event: StockDepositedInKindEvent) {
    this.transferShares(event);
  }

  private applyStockForciblySold(event: StockForciblySoldEvent) {
    this.tradeShares(
      this.ensurePosition(event.symbol),
      event.quantity,
      event.price,
      OrderSide.SELL
    );
  }

  private applyFutureClosingTradeAssociated(
    event: FutureClosingTradeAssociated
  ) {
    const position = this.getPosition(event.symbol);
    if (!position) {
      return;
    }
    const matchingOpeningTrade = _.findLast(position.trades, (trade) => {
      return (
        isSameDay(trade.timestamp, event.timestamp) &&
        areNumbersClose(trade.price, event.openingTradePrice)
      );
    });

    this.assert(
      !!matchingOpeningTrade,
      `No opening trade found with symbol ${event.symbol} and price ${event.openingTradePrice}.`,
      ERROR_CODES.MISSING_POSITION
    );
    matchingOpeningTrade.associateWithFutureClosingLot({
      price: event.closingTradePrice,
      timestamp: event.closingTradeDate,
      quantityBeingReduced: event.quantityBeingReduced,
      closingTradeQuantity: event.closingTradeQuantity,
    });
  }

  private transferShares(
    event: {
      quantity: BigNumber;
      symbol: string;
      currency: Currency;
      price: BigNumber;
      ordernetSymbol?: string;
    },
    template?: Position
  ) {
    assert(event.quantity.isPositive());

    const position = this.getOrCreatePosition(
      event.symbol,
      PositionSide.LONG,
      event.currency,
      undefined,
      undefined,
      undefined,
      { ordernetSymbol: event.ordernetSymbol }
    );
    this.increasePosition(position, event.quantity, event.price);
    const templateExchangeRate = template?.trades.find(
      (x) => !!x.exchangeRate
    )?.exchangeRate;
    this.recordTrade(
      position,
      OrderSide.BUY,
      event.quantity,
      event.price,
      templateExchangeRate
    );
  }

  private grantShares(event: {
    quantity: BigNumber;
    symbol: string;
    currency: Currency;
  }) {
    const position = this.getOrCreatePosition(
      event.symbol,
      PositionSide.LONG,
      event.currency,
      ZERO
    );
    const oldCost = position.cost;
    this.increasePosition(position, event.quantity, ZERO);
    position.resetAveragePriceAfterAdjustment(oldCost);
    this.recordTrade(position, OrderSide.BUY, event.quantity, ZERO);
  }

  static applyEvent(portfolio: Portfolio, event: BaseEvent) {
    const eventName = event.constructor.name.replace("Event", "");
    const handledMethodName = `apply${eventName}`;
    const handler = (
      portfolio as Portfolio & {
        [key: string]: ((evt: BaseEvent) => void) | undefined;
      }
    )[handledMethodName];

    if (typeof handler !== "function") {
      throw new Error(`Missing method ${handledMethodName}`);
    }

    portfolio.currentEvent = event;
    handler.call(portfolio, event);

    return portfolio;
  }

  // private calculateProfitAndLoss(
  //   quantity: BigNumber,
  //   price: BigNumber,
  //   position: Position,
  //   orderSide: OrderSide
  // ) {
  //   if (position.isInSameSide(orderSide)) {
  //     return 0;
  //   }
  //
  //   let priceDelta = price.minus(position.averageCostPerShare.averagePrice);
  //
  //   priceDelta = position.isLong ? priceDelta : priceDelta.negated();
  //
  //   return priceDelta.multipliedBy(quantity);
  // }

  private findForeignPosition(symbol: string, cost: BigNumber) {
    const foreignPositions = _.flatten(
      this.foreignAssets.map((x) => x.positionFunds)
    );
    const relevantForeignPosition = foreignPositions.find(
      (y) =>
        y.symbol === symbol ||
        y.cost.eq(cost.decimalPlaces(ORDERNET_CALCULATION_DECIMAL_PLACES))
    );

    return relevantForeignPosition;
  }

  getTotalCost(completions?: MarketInfoCompletions) {
    const numbers = [
      ...this.positions.map((x) =>
        x.getCostInAccountCurrencyWithCompletions(completions)
      ),
      ...this.foreignAssets.map((x) => x.cost),
    ];
    return sumBigNumbers(...numbers);
  }

  get missingExchangeRates(): ExchangeRateRequest[] {
    return [
      ...this.positions.flatMap((x) => x.missingExchangeRates),
      ...this.shareWithdrawals
        .filter((x) => x.currency !== ACCOUNT_CURRENCY)
        .map((x) => ({
          currency: x.currency,
          date: x.timestamp,
        })),
    ];
  }

  get missingQuotes(): QuoteRequest[] {
    return [
      ...this.positions
        .filter((x) => isEmptyNumberOrZero(x.cost) && !x.quantity.isZero())
        .map((x) => {
          return {
            date: x.trades[0].timestamp,
            symbol: x.symbol,
            currency: x.currency,
          };
        }),
      ...this.shareWithdrawals.map((x) => ({
        currency: x.currency,
        date: x.timestamp,
        symbol: x.symbol,
      })),
    ];
  }

  get positionTimeline(): PositionTimeline {
    const openPositions: PositionTimeline = this.positions.map((x) => ({
      start: x.timestamp,
      positionId: x.id,
    }));

    const closedPositions: PositionTimeline = Object.values(
      this.oldPositions
    ).flatMap((positionInstances) =>
      positionInstances.map(({ end, position }) => ({
        end,
        start: position.timestamp,
        positionId: position.id,
      }))
    );

    return [...closedPositions, ...openPositions];
  }

  toJSON() {
    return {
      positions: this.positions.map((x) => x.toJSON()),
      balance: this.balance.get().toJSON(),
      foreignAssets: this.foreignAssets.map((x) => x.toJSON()),
      commitments: this.capitalTax.tax.isZero()
        ? ZERO.toJSON()
        : this.capitalTax.tax.negated().toJSON(),
      totalCost: this.getTotalCost()
        .decimalPlaces(ORDERNET_CALCULATION_DECIMAL_PLACES)
        .toJSON(),
    };
  }

  getClosingTradeContext(symbol: string): {
    closingTrade: PositionLot;
    latestPosition: Position;
  } {
    let latestKnownPosition = this.getPosition(symbol);

    if (!latestKnownPosition) {
      const previousPositionLifetimes = this.oldPositions[symbol];
      assert(
        previousPositionLifetimes?.length,
        `Symbol ${symbol} has no closing trade`
      );
      const previousLifetime = _.last(previousPositionLifetimes);
      assert(previousLifetime, `Symbol ${symbol} has no closing trade`);
      latestKnownPosition = previousLifetime.position;
    }

    const closingTrade = _.last(latestKnownPosition.trades);
    assert(closingTrade, `Symbol ${symbol} has no closing trade`);

    return {
      latestPosition: latestKnownPosition,
      closingTrade,
    };
  }
}
