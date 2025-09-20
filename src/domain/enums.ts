import { Exchange } from "./exchanges";

export enum KnownOrdernetOperationCodes {
  FOREIGN_CURRENCY_POSITION_ACTION = "99028",
  USD_POSITION_PURCHASED_COMMITMENT_INCREASED = "99218",
  USD_SOLD_INCOME_RECEIVED = "99226",
  EURO_PURCHASED_COMMITMENT_INCREASED = "99117",
  EURO_SOLD_INCOME_RECEIVED = "99118",
  EURO_CASH_ACTION = "99119",
  CAPITAL_GAIN_TAX_RETURN = "9992983",
  CAPITAL_GAIN_TAX_RELATED = "9993983",
  DAILY_INTEREST = "9999905",
  FUTURE_CAPITAL_GAIN_TAX_RELATED = "9992985",
  CAPITAL_GAIN_TAX_RECORD_KEEPING = "9992975",
  CAPITAL_GAIN_TAX_RECORD_KEEPING2 = "9993975",
}

export const ORDERNET_EXCHANGE_CODES: Record<string, Exchange> = {
  L: Exchange.LSE,
  LN: Exchange.LSE,
  I: Exchange.BVME,
  N: Exchange.AEB,
  NA: Exchange.AEB,
  S: Exchange.EBS,
  G: Exchange.FRA,
  GR: Exchange.FRA,
};

export enum CorporateActionType {
  SYMBOL_CHANGE = "SYMBOL_CHANGE",
  SPLIT = "SPLIT",
}

export enum PositionSide {
  LONG = "LONG",
  SHORT = "SHORT",
}

export enum OrderSide {
  BUY = "BUY",
  SELL = "SELL",
}

export enum IncomeType {
  DIVIDEND = "DIVIDEND",
  INTEREST = "INTEREST",
}

export enum DepositWithdrawal {
  DEPOSIT = "DEPOSIT",
  WITHDRAWAL = "WITHDRAWAL",
}

export enum ExpenseType {
  TRADE_FEE = "TRADE_FEE",
  BROKER_FEE = "BROKER_FEE",
  MISC = "MISC",
  INTEREST = "INTEREST",
  FOREX_SPREAD = "FOREX_SPREAD",
  FUND_EXPENSE = "FUND_EXPENSE",
}

export enum PeriodType {
  FULL = "FULL",
  RECONSTRUCTED = "RECONSTRUCTED",
}

export enum ExpensePeriodType {
  DAILY = "DAILY",
  YEARLY = "YEARLY",
}

export const PositionSideUtils = {
  otherSide(side: PositionSide) {
    return side === PositionSide.LONG ? PositionSide.SHORT : PositionSide.LONG;
  },
  toOrderSide(side: PositionSide) {
    return side === PositionSide.LONG ? OrderSide.BUY : OrderSide.SELL;
  },
};

export const OrderSideUtils = {
  otherSide(side: OrderSide) {
    return side === OrderSide.BUY ? OrderSide.SELL : OrderSide.BUY;
  },
  toPositionSide(orderSide: OrderSide) {
    return orderSide === OrderSide.BUY ? PositionSide.LONG : PositionSide.SHORT;
  },
};

export enum ERROR_CODES {
  INVALID_ORDERNET_FORMAT = "INVALID_ORDERNET_FORMAT",
  PERSONAL_VIEW = "PERSONAL_VIEW",
  UNSUPPORTED_EXTENSION = "UNSUPPORTED_EXTENSION",
  LOGICAL_ERROR = "LOGICAL_ERROR",
  UNKNOWN_EVENT = "UNKNOWN_EVENT",
  MISSING_OPENING_TRADE = "MISSING_OPENING_TRADE",
  MISSING_POSITION = "MISSING_POSITION",
  MISSING_RIGHT = "MISSING_RIGHT",
  BOND_MATURING_QUANTITY_INCORRECT = "BOND_MATURING_QUANTITY_INCORRECT",
  MISSING_OPTIONS_CONTRACT = "MISSING_OPTIONS_CONTRACT",
}

export enum BrokerType {
  ORDERNET = "ORDERNET",
  INTERACTIVEBROKERS = "INTERACTIVEBROKERS",
}

export enum PortfolioState {
  AVAILABLE = "AVAILABLE",
  PROVISIONING = "PROVISIONING",
  INVALID = "INVALID",
  UPDATING = "UPDATING",
}
