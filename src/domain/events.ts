import BigNumber from "bignumber.js";
import { Currency, OptionContract } from "../common/types";
import { ACCOUNT_CURRENCY, ONE } from "./consts";
import { OrderSide } from "./enums";
import _ from "lodash";
import { startOfDay } from "date-fns";

export interface CashEvent {
  currency: Currency;
  amount: BigNumber;
  exchangeRate?: BigNumber | null;
}

export class BaseEvent {
  timestamp: Date = new Date(0);
  ordernetSymbol?: string;
  ordernetTransaction: Record<string, unknown> = {};

  equals(other: BaseEvent, omit: string[] = []): boolean {
    if (this.constructor !== other.constructor) {
      return false;
    }

    return this.innerEquals(other, omit);
  }

  innerEquals(other: BaseEvent, omit: string[] = []): boolean {
    return _.isEqual(
      {
        ..._.omit(this, "ordernetTransaction", ...omit),
        timestamp: startOfDay(this.timestamp),
      },
      {
        ..._.omit(other, "ordernetTransaction", ...omit),
        timestamp: startOfDay(other.timestamp),
      }
    );
  }
}

export class DepositEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public exchangeRate: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class WithdrawEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public exchangeRate: BigNumber,
    public notes: string,
    public currency: Currency
  ) {
    super();
  }
}

export class CommissionTakenEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public currency: Currency,
    public symbol: string,
    public isPurchasing: boolean = false,
    public notes: string = ""
  ) {
    super();
  }
}
export class CommissionRefundedEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public currency: Currency,
    public exchangeRate: BigNumber
  ) {
    super();
  }
}

export class ForeignCurrencyPurchasedEvent extends BaseEvent {
  constructor(
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency,
    public originalCurrency: Currency,
    public mainSymbolAccountCurrencyRate?: BigNumber
  ) {
    super();
  }
}

export class ForeignCurrencySoldEvent extends BaseEvent {
  constructor(
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency,
    public originalCurrency: Currency,
    public crossSymbolAccountCurrencyRate?: BigNumber
  ) {
    super();
  }
}

export class SharesTradedEvent extends BaseEvent {
  constructor(
    public orderSide: OrderSide,
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency,
    public exchange?: string,
    public isin?: string
  ) {
    super();
  }
}

export class ForeignTradeCostCommittedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public cost: BigNumber,
    public exchangeRate: BigNumber,
    public currency: Currency,
    public exchange?: string
  ) {
    super();
  }
}

export class ForeignSharesTradePaidEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public cost: BigNumber,
    public exchangeRate: BigNumber | undefined,
    public currency: Currency
  ) {
    super();
  }
}

export class ForeignSharesTradeFundReceived extends BaseEvent {
  constructor(
    public amount: BigNumber,
    public exchangeRate: BigNumber | undefined,
    public currency: Currency
  ) {
    super();
  }
}

export class DividendReceivedEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public exchangeRate: BigNumber,
    public currency: Currency,
    public symbol: string,
    public isin?: string
  ) {
    super();
  }

  innerEquals(other: DividendReceivedEvent, omit: string[] = []): boolean {
    if (!this.isin || !other.isin) {
      return super.innerEquals(other, omit);
    }

    if (this.isin !== other.isin) {
      return false;
    }
    return super.innerEquals(other, [...omit, "symbol"]);
  }
}

export class PaymentInLieuOfDividend extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public exchangeRate: BigNumber,
    public currency: Currency,
    public symbol: string,
    public isin?: string
  ) {
    super();
  }

  innerEquals(other: DividendReceivedEvent, omit: string[] = []): boolean {
    if (!this.isin || !other.isin) {
      return super.innerEquals(other, omit);
    }

    if (this.isin !== other.isin) {
      return false;
    }
    return super.innerEquals(other, [...omit, "symbol"]);
  }
}

export class DividendTaxPaidEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public currency: Currency,
    public exchangeRate: BigNumber,
    public symbol: string,
    public isin?: string
  ) {
    super();
  }

  innerEquals(other: DividendTaxPaidEvent, omit: string[] = []): boolean {
    if (!this.isin || !other.isin) {
      return super.innerEquals(other, omit);
    }

    if (this.isin !== other.isin) {
      return false;
    }
    return super.innerEquals(other, [...omit, "symbol"]);
  }
}

export class CapitalTaxPaidEvent extends BaseEvent implements CashEvent {
  currency = ACCOUNT_CURRENCY;

  constructor(public amount: BigNumber) {
    super();
  }
}

export class TaxReturnReceivedEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public currency: Currency,
    public exchangeRate: BigNumber
  ) {
    super();
  }
}

export class SharesDepositedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public averagePricePerShare: BigNumber,
    public currency: Currency,
    public isTransfer?: boolean,
    public exchangeRate?: BigNumber,
    public exchange?: string,
    public isin?: string
  ) {
    super();
  }
}

export class SharesWithdrawnEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class SharesGrantedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class CashReceived extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public exchangeRate = ONE,
    public currency = ACCOUNT_CURRENCY
  ) {
    super();
  }
}

export class CashAdjustedEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public exchangeRate = ONE,
    public currency = ACCOUNT_CURRENCY
  ) {
    super();
  }
}

export class BrokerManagementFeePaidEvent
  extends BaseEvent
  implements CashEvent
{
  currency = ACCOUNT_CURRENCY;
  exchangeRate = ONE;
  constructor(public amount: BigNumber) {
    super();
  }
}

export class FeePaidEvent extends BaseEvent implements CashEvent {
  constructor(
    public amount: BigNumber,
    public exchangeRate: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class SymbolChangedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public newSymbol: string,
    public newIsin: string
  ) {
    super();
  }
}

export class SymbolChangeSharePositionDecreaseEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class SymbolChangeSharePositionIncreaseEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class ForeignSharesProfitMovedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public amount: BigNumber,
    public exchangeRate: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class TaxCommitmentIncreasedEvent
  extends BaseEvent
  implements CashEvent
{
  constructor(public amount: BigNumber, public currency: Currency) {
    super();
  }
}

export class TaxCommitmentDecreasedEvent
  extends BaseEvent
  implements CashEvent
{
  constructor(public amount: BigNumber, public currency: Currency) {
    super();
  }
}

export class CapitalTaxBenefitIncreasedEvent extends BaseEvent {
  constructor(public amount: BigNumber) {
    super();
  }
}

export class CapitalTaxBenefitResetEvent extends BaseEvent {
  constructor() {
    super();
  }
}

export class SplitByQuantityEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantityChange: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class SplitEvent extends BaseEvent {
  constructor(public symbol: string, public toFactor: number) {
    super();
  }
}

export class ReverseSplitEvent extends BaseEvent {
  constructor(public symbol: string, public toFactor: number) {
    super();
  }
}

export class ReverseSplitByQuantityEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantityChange: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}
export class BondPartiallyMaturedEvent extends BaseEvent implements CashEvent {
  public currency = ACCOUNT_CURRENCY;

  constructor(
    public symbol: string,
    public amount: BigNumber,
    public quantity: BigNumber
  ) {
    super();
  }
}

export class BondMaturedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public remainingLoanAmount: BigNumber,
    public quantity: BigNumber
  ) {
    super();
  }
}

export class RightsIssuedEvent extends BaseEvent {
  constructor(public symbol: string, public quantity: BigNumber) {
    super();
  }
}

export class RightsRedeemedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber
  ) {
    super();
  }
}

export class OptionsRedeemedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber
  ) {
    super();
  }
}

export class RightsPurchasedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber
  ) {
    super();
  }
}

export class RightsSoldEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber
  ) {
    super();
  }
}

export class PositionOrRightsExpiredEvent extends BaseEvent {
  constructor(public symbol: string, public quantity: BigNumber) {
    super();
  }
}
export class BalanceInterestAccruedEvent
  extends BaseEvent
  implements CashEvent
{
  constructor(
    public amount: BigNumber,
    public exchangeRate: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class InterestAccruedEvent extends BaseEvent implements CashEvent {
  constructor(
    public symbol: string,
    public amount: BigNumber,
    public exchangeRate: BigNumber,
    public currency: Currency,
    public notes?: string
  ) {
    super();
  }
}

export class OverdraftInterestCollectedEvent
  extends BaseEvent
  implements CashEvent
{
  constructor(
    public amount: BigNumber,
    public exchangeRate: BigNumber | null,
    public currency: Currency,
    public notes?: string
  ) {
    super();
  }
}

export class OptionsPurchasedEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber
  ) {
    super();
  }
}

export class OptionsSoldEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber
  ) {
    super();
  }
}

// TODO: Merge with above event
export class ForeignOptionsTradedEvent extends BaseEvent {
  constructor(
    public orderSide: OrderSide,
    public optionsContract: OptionContract,
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency,
    public exchangeRate?: BigNumber,
    public exchange?: string,
    public isin?: string
  ) {
    super();
  }
}

export class ForeignFuturesTradedEvent extends BaseEvent {
  constructor(
    public orderSide: OrderSide,
    public symbol: string,
    public contractSize: BigNumber,
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency,
    public exchangeRate?: BigNumber,
    public exchange?: string,
    public isin?: string
  ) {
    super();
  }
}

export class DividendOrInterestTaxCalculated extends BaseEvent {
  constructor(public symbol: string, public tax: BigNumber) {
    super();
  }
}

export class StockDepositedInKindEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class StockForciblySoldEvent extends BaseEvent {
  constructor(
    public symbol: string,
    public quantity: BigNumber,
    public price: BigNumber,
    public currency: Currency
  ) {
    super();
  }
}

export class FutureClosingTradeAssociated extends BaseEvent {
  constructor(
    public symbol: string,
    // Not necessarily equal to the original lot, as it can be partially closed via multiple closing trades
    public quantityBeingReduced: BigNumber,
    public openingTradePrice: BigNumber,
    public closingTradeQuantity: BigNumber,
    public closingTradePrice: BigNumber,
    public closingTradeDate: Date
  ) {
    super();
  }
}
