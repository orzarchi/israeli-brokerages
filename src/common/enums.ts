export enum PositionSide {
  LONG = 'LONG',
  SHORT = 'SHORT',
}

export enum OrderSide {
  BUY = 'BUY',
  SELL = 'SELL',
}

export enum IncomeType {
  DIVIDEND = 'DIVIDEND',
  INTEREST = 'INTEREST',
}

export enum DepositWithdrawal {
  DEPOSIT = 'DEPOSIT',
  WITHDRAWAL = 'WITHDRAWAL',
}

export enum ExpenseType {
  TRADE_FEE = 'TRADE_FEE',
  BROKER_FEE = 'BROKER_FEE',
  MISC = 'MISC',
  INTEREST = 'INTEREST',
  FOREX_SPREAD = 'FOREX_SPREAD',
  FUND_EXPENSE = 'FUND_EXPENSE',
}

export enum PeriodType {
  FULL = 'FULL',
  RECONSTRUCTED = 'RECONSTRUCTED',
}

export enum ExpensePeriodType {
  DAILY = 'DAILY',
  YEARLY = 'YEARLY',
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
  INVALID_ORDERNET_FORMAT = 'INVALID_ORDERNET_FORMAT',
  PERSONAL_VIEW = 'PERSONAL_VIEW',
  UNSUPPORTED_EXTENSION = 'UNSUPPORTED_EXTENSION',
  LOGICAL_ERROR = 'LOGICAL_ERROR',
  UNKNOWN_EVENT = 'UNKNOWN_EVENT',
  MISSING_OPENING_TRADE = 'MISSING_OPENING_TRADE',
  MISSING_POSITION = 'MISSING_POSITION',
  MISSING_RIGHT = 'MISSING_RIGHT',
  BOND_MATURING_QUANTITY_INCORRECT = 'BOND_MATURING_QUANTITY_INCORRECT',
  MISSING_OPTIONS_CONTRACT = 'MISSING_OPTIONS_CONTRACT',
}

export enum UPLOAD_WARNINGS {
  STARTING_BALANCE_NOT_ZERO = 'STARTING_BALANCE_NOT_ZERO',
}

export enum IB_FILE_ERROR_CODES {
  OPEN_POSITIONS_LOTS = 'OPEN_POSITIONS_LOTS',
  UNSUPPORTED_TRANSACTION = 'UNSUPPORTED_TRANSACTION',
  UNSUPPORTED_EXTENSION = 'UNSUPPORTED_EXTENSION',
}

export enum IB_REPORT_ERROR_CODES {
  TOKEN_EXPIRED = '1012',
  TOKEN_INVALID = '1015',
}

export enum BrokerType {
  ORDERNET = 'ORDERNET',
  INTERACTIVEBROKERS = 'INTERACTIVEBROKERS',
}

export enum IBReportSyncStatus {
  REQUESTED = 'REQUESTED',
  MAX_TRIES_REACHED = 'MAX_TRIES_REACHED',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  TOKEN_INVALID = 'TOKEN_INVALID',
  ERROR = 'ERROR',
  COMPLETED = 'COMPLETED',
}

export enum PortfolioState {
  AVAILABLE = 'AVAILABLE',
  PROVISIONING = 'PROVISIONING',
  INVALID = 'INVALID',
  UPDATING = 'UPDATING',
}

export enum ReportType {
  PNL = 'PNL',
  DEPOSIT_WITHDRAWALS = 'DEPOSIT_WITHDRAWALS',
  DIVIDENDS = 'DIVIDENDS',
  EXPENSES = 'EXPENSES',
}

export enum SubscriptionPlan {
  FREE = 'FREE',
  PLUS = 'PLUS',
}
