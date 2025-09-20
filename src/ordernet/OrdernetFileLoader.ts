import BigNumber from "bignumber.js";
import XLSX from "xlsx";
import { parse } from "date-fns";
import { he } from "date-fns/locale";
import {
  convertToAccountTimeZone,
  localizeInAccountTimeZone,
} from "../common/dates";
import FileTransaction from "./FileTransaction";
import { OrdernetFileLoadingError } from "./exceptions";
import { ERROR_CODES } from "../domain/enums";
import _ from "lodash";
import { formatISODateString } from "../common/formatting";
import { parseCurrencyFromSymbol } from "../common/currency";
import { ACCOUNT_CURRENCY } from "../domain/consts";
import { Currency } from "../common/types";

enum OrdernetReportVersion {
  V1 = "V1",
  V2 = "V2",
}

const CORRECT_HEADERS_V1 = [
  "תאריך",
  "נייר/תנועה",
  "מס' נייר/תנועה",
  "פעולה",
  "כמות",
  "מחיר",
  "זכות נטו",
  "חובה נטו",
  "עמלה",
  "יתרה",
];

const CORRECT_HEADERS_V2 = [
  "תאריך",
  "סוג פעולה",
  "שם נייר",
  "מס' נייר / סימבול",
  "כמות",
  "שער ביצוע",
  "מטבע",
  "עמלת פעולה",
  "עמלת ברוקר",
  'תמורה במט"ח',
  "תמורה בשקלים",
  "יתרה שקלית",
  "אומדן מס רווחי הון",
];

const CORRECT_HEADERS_V2_ALT = [
  "תאריך",
  "סוג פעולה",
  "שם נייר",
  "מס' נייר / סימבול",
  "כמות",
  "שער ביצוע",
  "מטבע",
  "עמלת פעולה",
  "עמלות נלוות",
  'תמורה במט"ח',
  "תמורה בשקלים",
  "יתרה שקלית",
  "אומדן מס רווחי הון",
];

export type OrdernetFileLoaderLogger = { error?: (...args: unknown[]) => void };

export type OrdernetFileLoaderOptions = {
  logger?: OrdernetFileLoaderLogger;
};

type JsonTransaction = {
  date: string | number | Date;
  symbol?: string;
  notes?: string;
  quantity?: BigNumber.Value;
  price?: BigNumber.Value;
  inbound?: BigNumber.Value;
  outbound?: BigNumber.Value;
  balance?: BigNumber.Value;
  commission?: BigNumber.Value;
  approximateCapitalGainsTax?: BigNumber.Value;
  currency?: Currency | null;
  type?: string;
};

export default class OrdernetFileLoader {
  constructor(private readonly options: OrdernetFileLoaderOptions = {}) {}

  loadJsonLine(line: JsonTransaction): FileTransaction {
    const sanitizedType = this.sanitizeString(line.type ?? "");
    const sanitizedNotes = (line.notes ?? "").toString();
    const sanitizedSymbol = (line.symbol ?? "").toString();

    const rawDate =
      line.date instanceof Date ? line.date : new Date(line.date ?? 0);

    return this.createTransaction({
      date: localizeInAccountTimeZone(rawDate),
      symbol: sanitizedSymbol,
      notes: sanitizedNotes,
      quantity: line.quantity ?? "0",
      type: sanitizedType,
      inbound: line.inbound,
      price: line.price,
      outbound: line.outbound,
      balance: line.balance,
      commission: line.commission,
      approximateCapitalGainsTax: line.approximateCapitalGainsTax,
      currency: line.currency ?? null,
    });
  }

  async loadFile(filename: string, buffer: Buffer): Promise<FileTransaction[]> {
    let transactions: FileTransaction[];
    if (filename.toLowerCase().endsWith(".json")) {
      const parsed = JSON.parse(buffer.toString()) as JsonTransaction[];
      transactions = parsed.map((entry) => this.loadJsonLine(entry));
    } else if (filename.toLowerCase().endsWith(".xlsx")) {
      transactions = await this.loadXlsx(filename, buffer);
    } else {
      throw new OrdernetFileLoadingError(
        filename,
        ERROR_CODES.UNSUPPORTED_EXTENSION
      );
    }

    if (!transactions?.length) {
      throw new OrdernetFileLoadingError(
        filename,
        ERROR_CODES.INVALID_ORDERNET_FORMAT
      );
    }

    return transactions;
  }

  export(transactions: FileTransaction[]) {
    const pojos = transactions.map((tx) => ({
      date: formatISODateString(tx.date),
      symbol: tx.symbol,
      notes: tx.notes,
      quantity: tx.quantity.toString(),
      type: tx.type,
      inbound: tx.inbound.toString(),
      price: tx.price.toString(),
      outbound: tx.outbound.toString(),
      balance: tx.balance.toString(),
      commission: tx.commission.toString(),
      approximateCapitalGainsTax: tx.approximateCapitalGainsTax.toString(),
      currency: tx.currency,
    }));

    return JSON.stringify(pojos, null, 2);
  }

  private async loadXlsx(
    filename: string,
    buffer: Buffer
  ): Promise<FileTransaction[]> {
    const wb = XLSX.read(buffer, { type: "buffer" });
    if (wb.SheetNames.length !== 1) {
      throw new OrdernetFileLoadingError(
        filename,
        ERROR_CODES.INVALID_ORDERNET_FORMAT
      );
    }
    const array = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {
      header: 1,
      blankrows: false,
    }) as string[][];

    if (!array.length) {
      throw new OrdernetFileLoadingError(
        filename,
        ERROR_CODES.INVALID_ORDERNET_FORMAT
      );
    }

    const headers = array.shift()!;
    const version = this.detectVersion(headers);

    if (!version) {
      throw new OrdernetFileLoadingError(filename, ERROR_CODES.PERSONAL_VIEW);
    }

    try {
      if (version === OrdernetReportVersion.V1) {
        return array.map((line) => this.loadTableLineV1(filename, line));
      }

      return [...array]
        .reverse()
        .map((line) => this.loadTableLineV2(filename, line));
    } catch (err) {
      this.logError(`Error parsing excel file ${(err as Error).message}`);
      throw err;
    }
  }

  private detectVersion(headers: string[]): OrdernetReportVersion | null {
    if (
      _.isEqual(headers.slice(0, CORRECT_HEADERS_V1.length), CORRECT_HEADERS_V1)
    ) {
      return OrdernetReportVersion.V1;
    }

    const isV2 = [CORRECT_HEADERS_V2, CORRECT_HEADERS_V2_ALT].some(
      (v2Headers) => _.isEqual(headers.slice(0, v2Headers.length), v2Headers)
    );

    return isV2 ? OrdernetReportVersion.V2 : null;
  }

  private loadTableLineV1(filename: string, line: string[]): FileTransaction {
    const [
      dateStr,
      notes,
      symbol,
      type,
      quantity,
      price,
      inbound,
      outbound,
      commission,
      balance,
    ] = line;

    if (typeof dateStr !== "string") {
      throw new OrdernetFileLoadingError(
        filename,
        ERROR_CODES.INVALID_ORDERNET_FORMAT
      );
    }

    let date = new Date(dateStr.split("T")[0]);
    if (Number.isNaN(date.valueOf())) {
      try {
        date = convertToAccountTimeZone(
          parse(dateStr, "d בMMM y", new Date(), { locale: he })
        );
      } catch (err) {
        this.logError(`Error parsing file date ${dateStr}`);
        throw err;
      }
    }

    return this.createTransaction({
      date,
      symbol: symbol.toString(),
      notes,
      quantity,
      type,
      inbound,
      price: new BigNumber(price).div(100),
      outbound,
      balance,
      commission,
    });
  }

  private loadTableLineV2(filename: string, line: string[]): FileTransaction {
    const [
      dateStr,
      type,
      notes,
      symbol,
      quantity,
      price,
      currency,
      commission,
      brokerComission,
      inboundForeign,
      inbound,
      balance,
      approximatecapitalGainTax,
    ] = line.map((cell) => this.sanitizeString(cell));

    if (typeof dateStr !== "string") {
      throw new OrdernetFileLoadingError(
        filename,
        ERROR_CODES.INVALID_ORDERNET_FORMAT
      );
    }

    let date: Date;
    try {
      date = convertToAccountTimeZone(
        parse(dateStr, "dd/MM/yyyy", new Date(), { locale: he })
      );
    } catch (err) {
      this.logError(`Error parsing file date ${dateStr}`);
      throw err;
    }

    const inboundForeignAmount = new BigNumber(inboundForeign);
    const inboundInteger = inboundForeignAmount.isZero()
      ? new BigNumber(inbound)
      : inboundForeignAmount;
    const currencyBySymbol = parseCurrencyFromSymbol(currency.trim()) ?? null;
    const priceNumber = new BigNumber(price);

    return this.createTransaction({
      date,
      symbol: symbol.toString().replace("", ""),
      notes,
      quantity,
      type,
      inbound: inboundInteger.isPositive() ? inboundInteger : "0",
      price:
        currencyBySymbol === ACCOUNT_CURRENCY
          ? priceNumber.div(100)
          : priceNumber,
      outbound: inboundInteger.isPositive() ? "0" : inboundInteger.abs(),
      balance,
      commission: this.toBigNumber(commission).plus(
        this.toBigNumber(brokerComission)
      ),
      approximateCapitalGainsTax: approximatecapitalGainTax,
      currency: currencyBySymbol,
    });
  }

  private toBigNumber(value: unknown): BigNumber {
    if (value instanceof BigNumber) {
      return value;
    }

    const stringValue =
      value === undefined || value === null ? "0" : String(value);
    return new BigNumber(stringValue || "0");
  }

  private createTransaction(data: {
    date: Date;
    symbol: string;
    notes: string;
    quantity: BigNumber.Value;
    type: string;
    inbound?: BigNumber.Value;
    price?: BigNumber.Value;
    outbound?: BigNumber.Value;
    balance?: BigNumber.Value;
    commission?: BigNumber.Value;
    approximateCapitalGainsTax?: BigNumber.Value;
    currency?: Currency | null;
  }): FileTransaction {
    const transaction = new FileTransaction();
    transaction.date = data.date;
    transaction.symbol = data.symbol;
    transaction.notes = data.notes;
    transaction.quantity = this.toBigNumber(data.quantity);
    transaction.type = data.type;
    transaction.inbound = this.toBigNumber(data.inbound);
    transaction.price = this.toBigNumber(data.price);
    transaction.outbound = this.toBigNumber(data.outbound);
    transaction.balance = this.toBigNumber(data.balance);
    transaction.commission = this.toBigNumber(data.commission);
    transaction.approximateCapitalGainsTax = this.toBigNumber(
      data.approximateCapitalGainsTax
    );
    transaction.currency = data.currency ?? null;
    return transaction;
  }

  private logError(message: string) {
    if (this.options.logger?.error) {
      this.options.logger.error(message);
    } else if (typeof console !== "undefined" && console.error) {
      console.error(message);
    }
  }

  private sanitizeHebrew(text: string) {
    if (!text.includes("\u200e")) {
      return text.trim();
    }

    return text
      .split(" ")
      .map((segment) =>
        segment
          .split("\u200e")
          .reverse()
          .filter((part) => !!part)
          .join("")
      )
      .reverse()
      .join(" ");
  }

  private sanitizeString(cell: string) {
    if (!cell || !_.isString(cell)) {
      return cell;
    }

    const result = this.sanitizeHebrew(cell);
    // eslint-disable-next-line no-control-regex
    return result.replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
  }
}
