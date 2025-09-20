import _ from "lodash";
import Portfolio from "../domain/Portfolio";
import PortfolioIterator, {
  PortfolioIteratorOptions,
} from "../domain/PortfolioIterator";
import OrdernetEventGenerator from "./OrdernetEventGenerator";
import FileTransaction from "./FileTransaction";
import { BaseEvent } from "../domain/events";

export type OrdernetPortfolioBuilderOptions = {
  onNewStockName?: (symbol: string, name: string) => void;
  logger?: { error?: (...args: unknown[]) => void };
  applyNames?: (portfolio: Portfolio) => void;
};

export default class OrdernetPortfolioBuilder {
  public readonly stockNames = new Map<string, string>();
  private readonly options: OrdernetPortfolioBuilderOptions;

  constructor(
    private readonly ordernetEventGenerator: OrdernetEventGenerator,
    options: OrdernetPortfolioBuilderOptions = {}
  ) {
    this.options = options;
    this.patchRegisterKnownStock();
  }

  getOrdernetPortfolioIterator(
    orderNetTransactions: FileTransaction[],
    externalEvents: BaseEvent[] = []
  ): PortfolioIterator {
    const sanitizedOrdernetTransactions =
      this.decorruptOrdernetCorrectingEvents(orderNetTransactions);
    const events = sanitizedOrdernetTransactions.flatMap((tx) =>
      this.applyTransaction(tx)
    );

    const iteratorOptions: PortfolioIteratorOptions = {
      applyNames: (portfolio: Portfolio) => {
        this.applyStoredNames(portfolio);
        this.options.applyNames?.(portfolio);
      },
      logger: this.options.logger,
    };

    return new PortfolioIterator(
      _.sortBy([...events, ...externalEvents], (x) => x.timestamp),
      iteratorOptions
    );
  }

  private patchRegisterKnownStock() {
    const generator = this.ordernetEventGenerator as unknown as Record<
      string,
      unknown
    >;
    const original =
      typeof generator.registerKnownStock === "function"
        ? (
            generator.registerKnownStock as (
              symbol: string,
              name: string
            ) => void
          ).bind(this.ordernetEventGenerator)
        : undefined;

    generator.registerKnownStock = ((symbol: string, name: string) => {
      this.stockNames.set(symbol, name);
      this.options.onNewStockName?.(symbol, name);
      original?.(symbol, name);
    }) as (symbol: string, name: string) => void;
  }

  private applyStoredNames(portfolio: Portfolio) {
    portfolio.positions.forEach((position) => {
      const name = this.stockNames.get(position.symbol);
      if (name) {
        position.setName(name);
      }
    });
  }

  private applyTransaction(tx: FileTransaction) {
    return [...this.ordernetEventGenerator.getEvents(tx)].map((event) => {
      event.timestamp = tx.date;
      event.ordernetTransaction = tx as unknown as Record<string, unknown>;
      event.ordernetSymbol = tx.symbol;
      return event;
    });
  }

  private decorruptOrdernetCorrectingEvents(transactions: FileTransaction[]) {
    if (!transactions.length) {
      return [];
    }

    const finalTx: FileTransaction[] = [];
    let txForCurrentDay: FileTransaction[] = [];
    let currentDay = transactions[0].date;

    for (const tx of transactions) {
      if (tx.date.getTime() !== currentDay.getTime()) {
        currentDay = tx.date;
        finalTx.push(...txForCurrentDay);
        txForCurrentDay = [tx];
        continue;
      }

      const txBeingReverted = _.findLastIndex(txForCurrentDay, (otherTx) =>
        tx.offsetsTransaction(otherTx)
      );

      if (txBeingReverted !== -1) {
        txForCurrentDay.splice(txBeingReverted, 1);
        continue;
      }

      txForCurrentDay.push(tx);
    }

    finalTx.push(...txForCurrentDay);

    return finalTx;
  }
}
