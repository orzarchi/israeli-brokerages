import { BaseEvent } from "./events";
import Portfolio from "./Portfolio";
import { OrdernetReplayError } from "./exceptions";
import { addDays, startOfDay } from "date-fns";
import { ClassType } from "../common/type-utils";
import _ from "lodash";

export type PortfolioIteratorOptions = {
  applyNames?: (portfolio: Portfolio) => void;
  logger?: { error?: (...args: unknown[]) => void };
};

type PortfolioVisitor<T = BaseEvent> = (
  x: T,
  currentPortfolio: Portfolio,
  portfolioBefore: Portfolio | null,
  iteratorAtEvent: PortfolioIterator
) => void;
export default class PortfolioIterator {
  events: BaseEvent[] = [];
  currentEventIndex = -1;
  public portfolio: Portfolio = new Portfolio();
  private readonly options: PortfolioIteratorOptions;

  constructor(events: BaseEvent[], options: PortfolioIteratorOptions = {}) {
    this.events = events;
    this.options = options;
    this.advanceOne();
  }

  get isEmpty() {
    return !this.events.length;
  }

  get currentVersion() {
    return this.currentEventIndex + 1;
  }

  get latestVersion() {
    return this.events.length;
  }

  get nextEvent() {
    if (this.currentEventIndex === this.events.length - 1) {
      return null;
    }
    return this.events[this.currentEventIndex + 1];
  }

  get tradingStartDate() {
    return !this.events.length ? null : this.events[0].timestamp;
  }

  get latestTransactionDate() {
    if (!this.events.length) {
      return null;
    }

    const lastEvent = _.last(this.events);
    return lastEvent ? lastEvent.timestamp : null;
  }

  get handledEvents() {
    return this.events.slice(0, this.currentEventIndex + 1);
  }

  get currentEvent() {
    if (this.currentEventIndex < 0) {
      return null;
    }

    return this.events[this.currentEventIndex];
  }

  advanceToNow(visitor?: PortfolioVisitor) {
    return this.advanceToStartOfDate(new Date(), visitor);
  }

  advanceToStartOfDate(date: Date, visitor?: PortfolioVisitor) {
    const portfolioIterator = this.clone();
    if (
      !portfolioIterator.events.length ||
      portfolioIterator.events[0].timestamp >= date
    ) {
      return portfolioIterator;
    }

    let currentPortfolio = portfolioIterator.portfolio.clone();
    const currentEvent = portfolioIterator.currentEvent;

    if (visitor && currentEvent) {
      visitor(currentEvent, currentPortfolio, null, portfolioIterator.clone());
    }

    while (portfolioIterator.hasNext) {
      const nextEvent = portfolioIterator.nextEvent;
      if (!nextEvent || nextEvent.timestamp >= date) {
        break;
      }

      if (!portfolioIterator.advanceOne()) {
        break;
      }

      if (visitor) {
        const iteratorAtEvent = portfolioIterator.clone();
        const handledEvent = portfolioIterator.currentEvent;
        if (handledEvent) {
          visitor(
            handledEvent,
            portfolioIterator.portfolio,
            currentPortfolio,
            iteratorAtEvent
          );
        }
        currentPortfolio = portfolioIterator.portfolio.clone();
      }
    }

    return portfolioIterator;
  }

  getEventsOfType<T extends BaseEvent>(
    eventType: ClassType<T>,
    startDate: Date,
    endDate: Date,
    visitor?: PortfolioVisitor<T>
  ): T[] {
    const events: T[] = [];
    const portfolioIterator = this.reset().advanceToStartOfDate(startDate);
    portfolioIterator.advanceToStartOfDate(
      endDate,
      (event, portfolio, portfolioBefore, iteratorAtEvent) => {
        if (event instanceof eventType) {
          events.push(event);
          if (visitor) {
            visitor(event, portfolio, portfolioBefore, iteratorAtEvent);
          }
        }
      }
    );

    return events;
  }

  visitAllEvents(endDate: Date, visitor?: PortfolioVisitor<BaseEvent>) {
    if (!this.events.length) {
      return [];
    }

    const events: BaseEvent[] = [];
    const portfolioIterator = this.reset().advanceToStartOfDate(
      this.events[0].timestamp
    );
    portfolioIterator.advanceToStartOfDate(
      endDate,
      (event, portfolio, portfolioBefore, iteratorAtEvent) => {
        if (visitor) {
          visitor(event, portfolio, portfolioBefore, iteratorAtEvent);
        }
      }
    );

    return events;
  }

  getAllEventsOfType<T extends BaseEvent>(
    eventType: ClassType<T>,
    visitor?: PortfolioVisitor<T>
  ): T[] {
    if (!this.events.length) {
      return [];
    }

    const startEvent = this.currentEvent || this.events[0];
    const lastEvent = this.events[this.events.length - 1];
    return this.getEventsOfType(
      eventType,
      startEvent.timestamp,
      addDays(lastEvent.timestamp, 1),
      visitor
    );
  }

  getEventsUntil<T extends BaseEvent>(
    eventType: ClassType<T>,
    endDate: Date,
    visitor?: PortfolioVisitor<T>
  ): T[] {
    return this.getEventsOfType(
      eventType,
      this.events[0].timestamp,
      endDate,
      visitor
    );
  }

  getEventsInDay<T extends BaseEvent>(
    eventType: ClassType<T>,
    date: Date,
    visitor?: PortfolioVisitor<T>
  ): T[] {
    const startOfDate = startOfDay(date);
    return this.getEventsOfType(
      eventType,
      startOfDate,
      addDays(startOfDate, 1),
      visitor
    );
  }

  private get hasNext(): boolean {
    return !!this.nextEvent;
  }

  private advanceOne() {
    const event = this.nextEvent;
    if (!event) {
      return false;
    }

    try {
      Portfolio.applyEvent(this.portfolio, event);
      this.options.applyNames?.(this.portfolio);
    } catch (err) {
      let repr = "Couldn't serialize account";

      try {
        repr = JSON.stringify(
          { event: event, portfolio: this.portfolio },
          null,
          2
        );
      } catch (e) {
        // Ignore serialization errors while building log message
      }
      const message = `${
        (err as Error).message
      }\nAccount at error: ${repr.slice(0, 1500)}`;
      if (this.options.logger?.error) {
        this.options.logger.error(message);
      } else if (typeof console !== "undefined" && console.error) {
        console.error(message);
      }
      throw new OrdernetReplayError(
        this.currentEventIndex + 1,
        event,
        err as Error
      );
    }

    this.currentEventIndex += 1;
    this.portfolio.version = this.currentEventIndex + 1;
    return true;
  }

  clone() {
    const portfolioIterator = new PortfolioIterator(this.events, this.options);
    portfolioIterator.portfolio = this.portfolio.clone();
    portfolioIterator.currentEventIndex = this.currentEventIndex;
    return portfolioIterator;
  }

  sliceForward(currentEventIndex: number) {
    const portfolioIterator = new PortfolioIterator(
      this.events.slice(currentEventIndex),
      this.options
    );
    portfolioIterator.portfolio = this.portfolio.clone();
    portfolioIterator.currentEventIndex = 0;
    return portfolioIterator;
  }

  reset() {
    return new PortfolioIterator(this.events, this.options);
  }
}
