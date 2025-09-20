import {
  BondMaturedEvent,
  BondPartiallyMaturedEvent,
  BrokerManagementFeePaidEvent,
  CapitalTaxBenefitIncreasedEvent,
  CapitalTaxBenefitResetEvent,
  CapitalTaxPaidEvent,
  CashAdjustedEvent,
  CashReceived,
  CommissionRefundedEvent,
  CommissionTakenEvent,
  DividendOrInterestTaxCalculated,
  DividendReceivedEvent,
  DividendTaxPaidEvent,
  FeePaidEvent,
  DepositEvent,
  ForeignCurrencyPurchasedEvent,
  ForeignCurrencySoldEvent,
  ForeignOptionsTradedEvent,
  ForeignSharesProfitMovedEvent,
  ForeignSharesTradePaidEvent,
  ForeignTradeCostCommittedEvent,
  InterestAccruedEvent,
  OptionsPurchasedEvent,
  OptionsRedeemedEvent,
  OptionsSoldEvent,
  PositionOrRightsExpiredEvent,
  ReverseSplitByQuantityEvent,
  RightsIssuedEvent,
  RightsRedeemedEvent,
  RightsSoldEvent,
  SharesDepositedEvent,
  SharesGrantedEvent,
  SharesTradedEvent,
  SharesWithdrawnEvent,
  SplitByQuantityEvent,
  StockDepositedInKindEvent,
  StockForciblySoldEvent,
  SymbolChangeSharePositionDecreaseEvent,
  SymbolChangeSharePositionIncreaseEvent,
  TaxCommitmentDecreasedEvent,
  TaxReturnReceivedEvent,
  WithdrawEvent,
  OverdraftInterestCollectedEvent,
  ForeignSharesTradeFundReceived,
} from "../domain/events";
import {
  ACCOUNT_CURRENCY,
  CURRENCY_CONVERSION_DECIMAL_PLACES,
  ONE,
  ORDERNET_CALCULATION_NEW_VERSION_PRICE_CALCULATION,
  ZERO,
} from "../domain/consts";
import { Currency, OptionContract } from "../common/types";
import FileTransaction from "../technical/FileTransaction";
import { KnownOrdernetOperationCodes } from "./enums";
import { ORDERNET_EXCHANGE_CODES } from "./enums";
import { OrderSide } from "../domain/enums";
import BigNumber from "bignumber.js";
import { parse, startOfDay } from "date-fns";
import { hasEnglish, hasHebrew, isEmptyNumberOrZero } from "../domain/utils";
import assert from "assert";
import { OrdernetUnsupportedEventError } from "../domain/exceptions";

const HEBREW_REGEX = /[\u0590-\u05FF]/g;
const FULLNAME_THEN_SYMBOL_REGEX = /[\w.\- |']+ ?\((\w+)\)?/;

export type OrdernetEventGeneratorOptions = {
  onNewStockName?: (symbol: string, name: string) => void;
};

export default class OrdernetEventGenerator {
  constructor(private readonly options: OrdernetEventGeneratorOptions = {}) {}

  private registerKnownStock(symbol: string, name: string) {
    this.options.onNewStockName?.(symbol, name);
  }

  *getEvents(transaction: FileTransaction) {
    if (
      [
        KnownOrdernetOperationCodes.CAPITAL_GAIN_TAX_RETURN,
        KnownOrdernetOperationCodes.CAPITAL_GAIN_TAX_RELATED,
        KnownOrdernetOperationCodes.FUTURE_CAPITAL_GAIN_TAX_RELATED,
        KnownOrdernetOperationCodes.CAPITAL_GAIN_TAX_RECORD_KEEPING,
        KnownOrdernetOperationCodes.CAPITAL_GAIN_TAX_RECORD_KEEPING2,
      ].includes(transaction.symbol as KnownOrdernetOperationCodes)
    ) {
      yield* this.handleCapitalGainTax(transaction);
      return;
    }

    if (
      [
        "העברה",
        "הע/פנמ",
        "פע.בצק",
        "העברה מזומן בשח",
        "שונות מזומן בשח",
        "פעולה בצק מזומן בשח",
      ].includes(transaction.type)
    ) {
      if (transaction.inbound.isZero()) {
        yield new WithdrawEvent(
          transaction.outbound,
          ONE,
          transaction.notes,
          ACCOUNT_CURRENCY
        );
      } else {
        yield new DepositEvent(transaction.inbound, ONE, ACCOUNT_CURRENCY);
      }
    } else if (["משיכת מטח לחול"].includes(transaction.type)) {
      yield new WithdrawEvent(
        transaction.quantity,
        transaction.price,
        transaction.notes,
        this.tryGuessCurrency(transaction)
      );
    } else if (
      ["מש/עמל", "מ/ע/סכ", "משיכת עמלה מטח"].includes(transaction.type)
    ) {
      yield new CommissionTakenEvent(
        transaction.quantity,
        this.tryGuessCurrency(transaction),
        this.tryGuessForeignSymbol(transaction).symbol,
        false,
        transaction.notes
      );
    } else if (transaction.type === "הפ/עמל") {
      yield new CommissionRefundedEvent(
        transaction.quantity,
        this.tryGuessCurrency(transaction),
        transaction.price
      );
    } else if (
      transaction.type === "קניה חול מטח" ||
      transaction.type === "קניה קרנות מטח"
    ) {
      // ordernet v2
      const netCost = transaction.outbound.minus(transaction.commission);
      const currency = this.tryGuessCurrency(transaction);
      const price = netCost
        .minus(transaction.commission)
        .div(transaction.quantity)
        .decimalPlaces(
          ORDERNET_CALCULATION_NEW_VERSION_PRICE_CALCULATION,
          BigNumber.ROUND_UP
        );
      yield new SharesTradedEvent(
        OrderSide.BUY,
        transaction.symbol,
        transaction.quantity,
        price,
        currency
      );
      yield new ForeignSharesTradePaidEvent(
        transaction.symbol,
        netCost,
        undefined,
        currency
      );
      yield new CommissionTakenEvent(
        transaction.commission,
        currency,
        transaction.symbol,
        true,
        transaction.notes
      );
    } else if (['ק/חו"ל'].includes(transaction.type)) {
      const optionContract = this.tryGetForeignOptionsContract(transaction);
      const currency = this.tryGuessCurrency(transaction);
      if (optionContract) {
        yield new ForeignOptionsTradedEvent(
          OrderSide.BUY,
          optionContract,
          transaction.quantity,
          transaction.price,
          currency
        );
      } else {
        yield new SharesTradedEvent(
          OrderSide.BUY,
          this.tryGuessForeignSymbol(transaction, true).symbol,
          transaction.quantity,
          transaction.price,
          currency
        );
      }
    } else if (
      ["מכירה חול מטח", "מכירה קרנות מטח"].includes(transaction.type)
    ) {
      const currency = this.tryGuessCurrency(transaction);

      yield new SharesTradedEvent(
        OrderSide.SELL,
        transaction.symbol,
        transaction.quantity,
        transaction.price,
        currency
      );

      yield new ForeignSharesTradeFundReceived(
        transaction.inbound.plus(transaction.commission),
        undefined,
        currency
      );

      yield new CommissionTakenEvent(
        transaction.commission,
        currency,
        transaction.symbol,
        false,
        transaction.notes
      );
    } else if (['מ/חו"ל'].includes(transaction.type)) {
      const optionContract = this.tryGetForeignOptionsContract(transaction);
      const currency = this.tryGuessCurrency(transaction);
      if (optionContract) {
        yield new ForeignOptionsTradedEvent(
          OrderSide.SELL,
          optionContract,
          transaction.quantity,
          transaction.price,
          currency
        );
      } else {
        yield new SharesTradedEvent(
          OrderSide.SELL,
          this.tryGuessForeignSymbol(transaction, true).symbol,
          transaction.quantity,
          transaction.price,
          currency
        );
      }
    } else if (["קניה", "קניה שח"].includes(transaction.type)) {
      if (this.isForexRelated(transaction)) {
        const currency = this.tryGuessCurrency(transaction);
        yield new ForeignCurrencyPurchasedEvent(
          transaction.quantity,
          transaction.outbound
            .minus(transaction.commission)
            .div(transaction.quantity)
            .decimalPlaces(
              CURRENCY_CONVERSION_DECIMAL_PLACES,
              BigNumber.ROUND_HALF_DOWN
            ),
          currency as Currency,
          ACCOUNT_CURRENCY
        );
        yield* this.tryGetCommision(transaction, false, true);
      } else {
        this.registerKnownStock(
          transaction.symbol.toString(),
          transaction.notes
        );
        yield new SharesTradedEvent(
          OrderSide.BUY,
          transaction.symbol.toString(),
          transaction.quantity,
          transaction.price,
          ACCOUNT_CURRENCY
        );
        yield* this.tryGetCommision(transaction, true);
      }
    } else if (["מכירה", "מכירה שח"].includes(transaction.type)) {
      if (
        transaction.symbol ===
        KnownOrdernetOperationCodes.FOREIGN_CURRENCY_POSITION_ACTION
      ) {
        const comissionEvents = [...this.tryGetCommision(transaction)];
        yield* comissionEvents;
        const totalCommission = BigNumber.sum(
          ...comissionEvents.map((x) => x.amount)
        );
        const calculatedPrice = transaction.inbound
          .plus(totalCommission.isNaN() ? ZERO : totalCommission)
          .div(transaction.quantity)
          .decimalPlaces(
            CURRENCY_CONVERSION_DECIMAL_PLACES,
            BigNumber.ROUND_HALF_DOWN
          );
        yield new ForeignCurrencySoldEvent(
          transaction.quantity,
          calculatedPrice,
          this.tryGuessCurrency(transaction),
          ACCOUNT_CURRENCY
        );
      } else {
        this.registerKnownStock(
          transaction.symbol.toString(),
          transaction.notes
        );
        yield new SharesTradedEvent(
          OrderSide.SELL,
          transaction.symbol.toString(),
          transaction.quantity,
          transaction.price,
          ACCOUNT_CURRENCY
        );
        yield* this.tryGetCommision(transaction);
      }
    } else if (transaction.type === "משיכה") {
      const currency = this.tryGuessCurrency(transaction);
      const { symbol, exchange } = this.tryGuessForeignSymbol(transaction);

      if (this.isBankAccount(transaction.notes)) {
        if (currency !== ACCOUNT_CURRENCY) {
          yield new WithdrawEvent(
            transaction.quantity,
            transaction.price,
            transaction.notes,
            currency
          );
        }
      } else if (currency === "USD") {
        if (transaction.notes.includes("$התחיבות")) {
          yield new ForeignTradeCostCommittedEvent(
            symbol,
            transaction.quantity,
            transaction.price,
            "USD",
            exchange
          );
        } else if (transaction.notes.includes("$")) {
          yield new ForeignSharesTradePaidEvent(
            symbol,
            transaction.quantity,
            transaction.price,
            "USD"
          );
        } else if (
          transaction.notes === `משיכת מט"ח` ||
          this.isForexRelated(transaction)
        ) {
          yield new WithdrawEvent(
            transaction.quantity,
            transaction.price,
            transaction.notes,
            currency
          );
        } else {
          yield new SharesWithdrawnEvent(
            symbol,
            transaction.quantity,
            currency
          );
        }
      } else if (currency === "EUR") {
        if (
          transaction.symbol ===
          KnownOrdernetOperationCodes.EURO_PURCHASED_COMMITMENT_INCREASED
        ) {
          yield new ForeignTradeCostCommittedEvent(
            symbol,
            transaction.quantity,
            transaction.price,
            "EUR",
            exchange
          );
        } else if (
          transaction.symbol === KnownOrdernetOperationCodes.EURO_CASH_ACTION
        ) {
          yield new ForeignSharesTradePaidEvent(
            symbol,
            transaction.quantity,
            transaction.price,
            "EUR"
          );
        }
      } else if (transaction.notes.includes("מעוף")) {
        //todo options
      } else {
        yield new PositionOrRightsExpiredEvent(
          transaction.symbol,
          transaction.quantity
        );
      }
    } else if (
      ["הפ/דיב", "הפ/ד/ה", "הפקדה דיבידנד מטח"].includes(transaction.type)
    ) {
      yield new DividendReceivedEvent(
        transaction.quantity,
        transaction.price,
        this.tryGuessCurrency(transaction),
        this.tryGuessForeignSymbol(transaction).symbol
      );
      yield* this.tryGetCommision(transaction);
    } else if (transaction.type === "דיבדנד" || transaction.type === "דב/הון") {
      this.registerKnownStock(transaction.symbol, transaction.notes);
      yield new DividendReceivedEvent(
        transaction.inbound,
        ONE,
        ACCOUNT_CURRENCY,
        transaction.symbol
      );
    } else if (
      ["מש/מסח", "מש/מס", "משיכת מס חול מטח", "משיכת מס מטח"].includes(
        transaction.type
      )
    ) {
      yield new DividendTaxPaidEvent(
        transaction.quantity,
        this.tryGuessCurrency(transaction),
        transaction.price,
        this.tryGuessForeignSymbol(transaction).symbol
      );
    } else if (
      [
        "הפקדה מסח שנים קודמ",
        "משיכה מס שנים קודמות",
        "הפ/מסח",
        "הפקדה מס חול מטח",
      ].includes(transaction.type)
    ) {
      //מסח=מס חול
      yield new TaxReturnReceivedEvent(
        transaction.quantity,
        this.tryGuessCurrency(transaction),
        transaction.price
      );
    } else if (transaction.type === "הפ/חול") {
      const { symbol } = this.tryGuessForeignSymbol(transaction);

      yield new SharesDepositedEvent(
        symbol,
        transaction.quantity,
        transaction.price,
        this.tryGuessCurrency(transaction),
        true
      );
    } else if (transaction.type === "הפקדה ניע מחול") {
      yield new DepositEvent(
        transaction.quantity,
        transaction.price,
        this.tryGuessCurrency(transaction)
      );
    } else if (transaction.type === "הפקדה") {
      let symbol = transaction.symbol;
      const currency = this.tryGuessCurrency(transaction);

      if (this.isBankAccount(transaction.notes)) {
        yield new DepositEvent(
          transaction.quantity,
          transaction.price,
          currency
        );
      } else if (currency === "USD") {
        symbol = this.tryGuessForeignSymbol(transaction).symbol;
        if (
          transaction.notes.includes("לקבל") ||
          transaction.symbol ===
            KnownOrdernetOperationCodes.USD_SOLD_INCOME_RECEIVED
        ) {
          yield new ForeignSharesProfitMovedEvent(
            symbol,
            transaction.quantity,
            transaction.price,
            currency
          );
        } else if (transaction.notes.includes('הפקדת מט"ח')) {
          yield new DepositEvent(
            transaction.quantity,
            transaction.price,
            currency
          );
        } else if (this.isForexRelated(transaction)) {
          yield new DepositEvent(
            transaction.quantity,
            transaction.price,
            currency
          );
        } else {
          yield new SharesDepositedEvent(
            symbol,
            transaction.quantity,
            transaction.price,
            this.tryGuessCurrency(transaction),
            true
          );
        }
      } else if (currency === "EUR") {
        symbol = this.tryGuessForeignSymbol(transaction).symbol;
        if (
          transaction.notes.match(/תק$/) ||
          transaction.symbol ===
            KnownOrdernetOperationCodes.EURO_SOLD_INCOME_RECEIVED
        ) {
          yield new ForeignSharesProfitMovedEvent(
            symbol,
            transaction.quantity,
            transaction.price,
            currency
          );
        } else if (transaction.notes.includes('הפקדת מט"ח')) {
          yield new DepositEvent(
            transaction.quantity,
            transaction.price,
            currency
          );
        }
      } else if (symbol) {
        this.registerKnownStock(
          transaction.symbol.toString(),
          transaction.notes
        );
        yield new SharesDepositedEvent(
          symbol,
          transaction.quantity,
          transaction.price,
          currency,
          true
        );
      }
    } else if (
      [
        "ד.נהול",
        "נה/חש",
        "ד.טפול",
        "עמלה מזומן בשח",
        "דמי ניהול מזומן בשח",
        "דמי טפול מזומן בשח",
      ].includes(transaction.type) ||
      transaction.notes.includes("דמי נהול") ||
      transaction.notes.includes("דמי ניהול") ||
      (["עמלה", "ה/מערכ"].includes(transaction.type) &&
        transaction.notes.includes("דמי שימוש"))
    ) {
      if (!transaction.inbound.isZero()) {
        yield new CashReceived(transaction.inbound);
        return;
      }

      const amount = !transaction.outbound.isZero()
        ? transaction.outbound
        : transaction.quantity;
      yield new BrokerManagementFeePaidEvent(amount);
    } else if (
      ["עמלה", "שונות", "משיכה עמלת סוכן מטח"].includes(transaction.type)
    ) {
      if (!transaction.inbound.isZero()) {
        yield new CashReceived(transaction.inbound);
        return;
      }
      const amount = !transaction.outbound.isZero()
        ? transaction.outbound
        : transaction.quantity;
      yield new FeePaidEvent(
        amount,
        transaction.price,
        this.tryGuessCurrency(transaction)
      );
    } else if (transaction.type === "מכ/רכש") {
      yield new StockForciblySoldEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        transaction.quantity,
        transaction.price,
        this.tryGuessCurrency(transaction)
      );
      yield* this.tryGetCommision(transaction);
    } else if (transaction.type === "ק/חובה") {
      const amount = transaction.outbound;
      yield new CashAdjustedEvent(
        amount,
        transaction.price,
        this.tryGuessCurrency(transaction)
      );
    } else if (
      ["ריבית מזומן בשח", "מש/ריב", "משיכת ריבית מטח"].includes(
        transaction.type
      ) ||
      (transaction.type === "ריבית" && transaction.outbound.isGreaterThan(0))
    ) {
      // ריבית can mean two different events depending on outbound
      yield new OverdraftInterestCollectedEvent(
        isEmptyNumberOrZero(transaction.outbound)
          ? transaction.quantity
          : transaction.outbound,
        isEmptyNumberOrZero(transaction.outbound) ? transaction.price : null,
        this.tryGuessCurrency(transaction),
        transaction.notes
      );
    } else if (["ריבית", "ריבית בניע"].includes(transaction.type)) {
      if (transaction.inbound.isGreaterThan(0)) {
        yield new InterestAccruedEvent(
          transaction.symbol,
          transaction.inbound,
          ONE,
          ACCOUNT_CURRENCY,
          transaction.notes
        );
      } else {
        const amount = transaction.quantity.isZero()
          ? transaction.outbound
          : transaction.quantity;
        yield new FeePaidEvent(
          amount,
          transaction.price,
          this.tryGuessCurrency(transaction)
        );
      }
    } else if (transaction.type === "הפ/ריב") {
      yield new InterestAccruedEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        transaction.quantity,
        transaction.price,
        this.tryGuessCurrency(transaction)
      );
    } else if (["ק/רצף", "קניה רצף"].includes(transaction.type)) {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      const quantity = transaction.quantity;
      const price = transaction.price;
      yield new SharesTradedEvent(
        OrderSide.BUY,
        transaction.symbol.toString(),
        quantity,
        price,
        ACCOUNT_CURRENCY
      );

      yield* this.tryGetCommision(transaction, true);
    } else if (["מ/רצף", "מכירה רצף"].includes(transaction.type)) {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      if (
        transaction.notes.includes("זכויות") ||
        transaction.notes.includes(" זכו")
      ) {
        yield new RightsSoldEvent(
          transaction.symbol,
          transaction.quantity,
          transaction.price
        );
      } else {
        yield new SharesTradedEvent(
          OrderSide.SELL,
          transaction.symbol,
          transaction.quantity,
          transaction.price,
          ACCOUNT_CURRENCY
        );
      }

      yield* this.tryGetCommision(transaction);
    } else if (["מ/המרה", "משיכה המרה"].includes(transaction.type)) {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      const quantity = transaction.quantity;
      const price = transaction.price;
      yield new SymbolChangeSharePositionDecreaseEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        quantity,
        price,
        ACCOUNT_CURRENCY
      );
    } else if (["ה/המרה", "הפקדה המרה"].includes(transaction.type)) {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      const quantity = transaction.quantity;
      const price = transaction.price;
      if (this.isForexRelated(transaction)) {
        yield new DepositEvent(
          quantity,
          price,
          this.tryGuessCurrency(transaction)
        );
      } else {
        yield new SymbolChangeSharePositionIncreaseEvent(
          this.tryGuessForeignSymbol(transaction).symbol,
          quantity,
          price,
          this.tryGuessCurrency(transaction)
        );
      }
    } else if (transaction.type === "ק/המרה") {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      yield new OptionsRedeemedEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        transaction.quantity,
        transaction.price
      );
      yield* this.tryGetCommision(transaction, true);
    } else if (transaction.type === "הפ/הון") {
      const { symbol } = this.tryGuessForeignSymbol(transaction);
      this.registerKnownStock(symbol, transaction.notes);
      const quantity = transaction.quantity;
      if (quantity.isPositive()) {
        yield new SplitByQuantityEvent(symbol, quantity, ACCOUNT_CURRENCY);
      } else {
        yield new ReverseSplitByQuantityEvent(
          symbol,
          quantity,
          ACCOUNT_CURRENCY
        );
      }
    } else if (transaction.type === "פדיון") {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      yield new BondPartiallyMaturedEvent(
        transaction.symbol.toString(),
        transaction.inbound.plus(transaction.commission),
        transaction.quantity
      );
      yield* this.tryGetCommision(transaction);
    } else if (transaction.type === "פד/מלא") {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      yield new BondMaturedEvent(
        transaction.symbol.toString(),
        transaction.inbound,
        transaction.quantity
      );
    } else if (transaction.type === "זכויות") {
      const quantity = transaction.quantity;
      yield new RightsIssuedEvent(transaction.symbol.toString(), quantity);
      yield* this.tryGetCommision(transaction, true);
    } else if (
      transaction.type === "ק/נ.זכ" ||
      transaction.type === "ה/נ.זכ" ||
      transaction.type === "הפק/נז"
    ) {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      yield new RightsRedeemedEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        transaction.quantity,
        transaction.price
      );
      yield* this.tryGetCommision(transaction, true);
    } else if (
      transaction.type === "מ/נ.זכ" ||
      transaction.type === "מ/מחיק" ||
      transaction.type === "משכ/נז"
    ) {
      yield new PositionOrRightsExpiredEvent(
        transaction.symbol,
        transaction.quantity
      );
    } else if (transaction.type === "מ/ממוש") {
      //TODO: More examples needed
      if (transaction.inbound.isGreaterThan(0)) {
        yield new SharesTradedEvent(
          OrderSide.SELL,
          transaction.symbol,
          transaction.quantity,
          transaction.price,
          this.tryGuessCurrency(transaction)
        );
      }

      yield* this.tryGetCommision(transaction);
    } else if (transaction.type === "הטבה") {
      yield new SharesGrantedEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        transaction.quantity,
        this.tryGuessCurrency(transaction)
      );
    } else if (transaction.type === "ה/ארבט") {
      yield new SharesDepositedEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        transaction.quantity,
        transaction.price,
        "USD", //TODO find other cases?,
        false
      );
    } else if (transaction.type === "מ/ארבט") {
      yield new SharesWithdrawnEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        transaction.quantity,
        "USD" //TODO find other cases?
      );
    } else if (transaction.type === "ק/מעוף") {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      yield new OptionsPurchasedEvent(
        transaction.symbol,
        transaction.quantity,
        transaction.price
      );
      yield* this.tryGetCommision(transaction, true, true);
    } else if (transaction.type === "מ/מעוף") {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      yield new OptionsSoldEvent(
        transaction.symbol,
        transaction.quantity,
        transaction.price
      );
      yield* this.tryGetCommision(transaction, true, true);
    } else if (transaction.type === "מ/פקעה") {
      const optionsContract = this.tryGetForeignOptionsContract(transaction);
      if (optionsContract) {
        yield new PositionOrRightsExpiredEvent(
          optionsContract.contractSymbol,
          transaction.quantity
        );
      } else {
        this.registerKnownStock(
          transaction.symbol.toString(),
          transaction.notes
        );
        yield new PositionOrRightsExpiredEvent(
          transaction.symbol,
          transaction.quantity
        );
      }
    } else if (transaction.type === "מש/המר") {
      const { crossSymbol } = this.tryParseCurrencyConversion(transaction);
      yield new WithdrawEvent(
        transaction.quantity,
        transaction.quantity,
        transaction.notes,
        crossSymbol
      );
    } else if (transaction.type === "הפ/המר") {
      const { symbol } = this.tryParseCurrencyConversion(transaction);
      yield new DepositEvent(transaction.quantity, transaction.price, symbol);
    } else if (transaction.type === "הפ/פד") {
      const currency = this.tryGuessCurrency(transaction);
      yield new CashReceived(transaction.quantity, transaction.price, currency);
    } else if (transaction.type === "ד/בעין" || transaction.type === "ק/מס") {
      this.registerKnownStock(transaction.symbol.toString(), transaction.notes);
      yield new StockDepositedInKindEvent(
        this.tryGuessForeignSymbol(transaction).symbol,
        transaction.quantity,
        transaction.price,
        this.tryGuessCurrency(transaction)
      );
    } else if (transaction.type === "מס") {
      yield new CapitalTaxPaidEvent(transaction.outbound);
    } else if (transaction.type === "ה/לחול") {
      yield new WithdrawEvent(
        transaction.quantity,
        transaction.quantity,
        transaction.notes,
        this.tryGuessCurrency(transaction)
      );
    } else if (
      transaction.type === 'ק/מט"ח' ||
      transaction.type === 'מ/מט"ח' ||
      transaction.type === "מש/חוץ" ||
      transaction.type === "ק/רעיו" ||
      transaction.type === "מ/רעיו"
    ) {
      yield* this.tryGetCommision(transaction);
      // wat
    } else {
      throw new OrdernetUnsupportedEventError(transaction);
    }
  }

  private isForexRelated(transaction: FileTransaction) {
    return (
      transaction.notes.startsWith("S ") ||
      transaction.notes.startsWith("B ") ||
      transaction.notes === 'דולר ארה"ב' ||
      transaction.notes.includes("$ דולר") ||
      transaction.symbol ===
        KnownOrdernetOperationCodes.FOREIGN_CURRENCY_POSITION_ACTION ||
      transaction.symbol === "דולר" ||
      transaction.notes.includes("יורו ")
    );
  }

  tryGuessCurrency(transaction: FileTransaction): Currency {
    if (transaction.currency) {
      const isCurrencyConversion = transaction.notes.includes(
        transaction.currency
      );
      if (!isCurrencyConversion) {
        return transaction.currency;
      }
    }

    const nameHasEnglish = hasEnglish(transaction.notes);
    // const hasHebrew = transaction.notes.match(HEBREW_REGEX);
    const symbol = transaction.symbol.toString();

    if (
      transaction.notes.includes("יורו ") ||
      transaction.notes.includes("EUR/") ||
      transaction.notes.includes(" EUR ") ||
      transaction.notes.match(/[ -]IE/) ||
      [
        KnownOrdernetOperationCodes.EURO_CASH_ACTION,
        KnownOrdernetOperationCodes.EURO_PURCHASED_COMMITMENT_INCREASED,
        KnownOrdernetOperationCodes.EURO_SOLD_INCOME_RECEIVED,
      ].includes(transaction.symbol as KnownOrdernetOperationCodes)
    ) {
      return "EUR";
    }

    const newVar =
      (transaction.notes.includes("$") &&
        symbol === KnownOrdernetOperationCodes.USD_SOLD_INCOME_RECEIVED) ||
      this.isForexRelated(transaction) ||
      (transaction.notes.match(/[ -]US|\$/) && !hasHebrew(transaction.notes)) ||
      transaction.notes.match(/\w+ *\(\w+\)?/) ||
      symbol ===
        KnownOrdernetOperationCodes.USD_POSITION_PURCHASED_COMMITMENT_INCREASED ||
      symbol === KnownOrdernetOperationCodes.FOREIGN_CURRENCY_POSITION_ACTION ||
      (nameHasEnglish && symbol.length === 8);

    if (newVar || (nameHasEnglish && symbol.startsWith("10"))) {
      return "USD";
    }

    return ACCOUNT_CURRENCY;
  }

  private isBankAccount(str: string) {
    const isBankAccount = /\d{2}\/\d{2,3}\/\d{6,9}/;

    return isBankAccount.test(str);
  }

  private tryGuessForeignSymbol(
    transaction: FileTransaction,
    guaranteedForeign?: boolean
  ): { symbol: string; exchange?: string } {
    const normalize = (symbol: string) => {
      return symbol.toUpperCase().replace("/", ".");
    };

    if (
      !guaranteedForeign &&
      this.tryGuessCurrency(transaction) === ACCOUNT_CURRENCY
    ) {
      return { symbol: transaction.symbol };
    }

    const notes = transaction.notes;
    const parts = notes.split(" ").filter((x) => !!x);
    let symbol = parts[0];
    let exchange;
    const symbolRegexMatch = notes.match(FULLNAME_THEN_SYMBOL_REGEX);
    if (symbolRegexMatch) {
      symbol = symbolRegexMatch[1];
    } else if (notes.endsWith(" IE") || notes.endsWith(" US")) {
      symbol = parts[parts.length - 2];
    } else if (notes.includes("-US")) {
      symbol = notes.split("-")[0];
    } else if (notes.match(HEBREW_REGEX)) {
      const newSymbol = symbol.replace(HEBREW_REGEX, "");
      if (newSymbol.length >= 4 && newSymbol.length <= 5) {
        symbol = newSymbol;
      } else if (newSymbol.length >= 6 && symbol.endsWith("US")) {
        symbol = newSymbol.slice(0, -2);
      }
    }

    symbol = normalize(symbol);
    // IWDA L $התחיבות
    if (
      parts.length > 2 &&
      !["US", "U", "$"].includes(parts[1]) &&
      [
        KnownOrdernetOperationCodes.USD_POSITION_PURCHASED_COMMITMENT_INCREASED,
        KnownOrdernetOperationCodes.USD_SOLD_INCOME_RECEIVED,
        KnownOrdernetOperationCodes.EURO_PURCHASED_COMMITMENT_INCREASED,
        KnownOrdernetOperationCodes.EURO_SOLD_INCOME_RECEIVED,
      ].includes(transaction.symbol as KnownOrdernetOperationCodes)
    ) {
      exchange = parts[1];
    }

    const normalizedExchange = exchange
      ? ORDERNET_EXCHANGE_CODES[
          exchange as keyof typeof ORDERNET_EXCHANGE_CODES
        ]
      : undefined;

    return { symbol, exchange: normalizedExchange };
  }

  private *tryGetCommision(
    transaction: FileTransaction,
    isPurchasing?: boolean,
    forceUseCommissionField?: boolean
  ) {
    assert(
      !transaction.commission.isNegative(),
      "commission cannot be negative"
    );

    const commission: BigNumber = forceUseCommissionField
      ? transaction.commission
      : transaction.calculatedCommission;
    if ((commission.comparedTo(0) ?? 0) > 0) {
      yield new CommissionTakenEvent(
        commission,
        ACCOUNT_CURRENCY,
        transaction.symbol.toString(),
        isPurchasing,
        transaction.notes
      );
    }
  }

  private tryParseCurrencyConversion(transaction: FileTransaction) {
    const parts = transaction.notes.split(" ");
    const currencies = parts[1].split("/");
    return {
      symbol: currencies[1] as Currency,
      crossSymbol: currencies[0] as Currency,
    };
  }

  private tryGetForeignOptionsContract(
    transaction: FileTransaction
  ): OptionContract | null {
    const regex = /([A-Z]{1,5})(\d{6})([PC])([0-9.]+)/;
    const matches = transaction.notes.match(regex);
    if (!matches) {
      return null;
    }

    return {
      contractSymbol: transaction.notes,
      underlyingSymbol: matches[1],
      expirationDate: parse(matches[2], "ddMMyy", startOfDay(new Date())),
      type: matches[3] as OptionContract["type"],
      strikePrice: new BigNumber(matches[4]),
    };
  }

  private *handleCapitalGainTax(transaction: FileTransaction) {
    if (["קניה", "קניה שח"].includes(transaction.type)) {
      if (transaction.notes === "מס ששולם") {
        yield new CapitalTaxPaidEvent(transaction.quantity);
      } else if (transaction.notes.includes("מס תקבולים")) {
        // tax being paid - it was not meant to be paid in the first place, and will be withdrawn soon
        yield new CapitalTaxPaidEvent(transaction.quantity);
      }
    } else if (["מכירה", "מכירה שח"].includes(transaction.type)) {
      if (transaction.notes === "זיכוי מס") {
        yield new TaxReturnReceivedEvent(
          transaction.cost,
          this.tryGuessCurrency(transaction),
          transaction.price
        );
      } else if (transaction.notes.includes("מס תקבולים")) {
        // tax being withdrawn - when it was not meant to be paid in the first place?
        yield new TaxReturnReceivedEvent(
          transaction.cost,
          this.tryGuessCurrency(transaction),
          transaction.price
        );
      }
    } else if (transaction.type === "הפקדה") {
      const { symbol } = this.tryGuessForeignSymbol(transaction);
      if (transaction.notes.includes("מס תקבולים")) {
        // tax being 'deposited' - for record keeping only?
        yield new DividendOrInterestTaxCalculated(symbol, transaction.quantity);
      } else if (transaction.notes === "מגן מס") {
        yield new CapitalTaxBenefitIncreasedEvent(transaction.cost);
      } else if (transaction.notes === "מס עתידי") {
        //todo tax
      }
    } else if (transaction.type === "משיכה") {
      if (transaction.notes.includes("איפוס מגן מס")) {
        yield new CapitalTaxBenefitResetEvent();
      } else if (transaction.notes.includes("מס עתידי")) {
        //todo tax
      } else if (transaction.notes.includes("מס לשלם")) {
        // Tax was not paid, but the running count of is now reduced because tax was recorded twice
        yield new TaxCommitmentDecreasedEvent(
          transaction.cost,
          ACCOUNT_CURRENCY
        );
      }
    }
  }
}
