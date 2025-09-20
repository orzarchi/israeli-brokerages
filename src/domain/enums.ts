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

export enum PortfolioState {
  AVAILABLE = "AVAILABLE",
  PROVISIONING = "PROVISIONING",
  INVALID = "INVALID",
  UPDATING = "UPDATING",
}
