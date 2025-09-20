import { ExchangeRate, Quote } from "../common/types";
import BigNumber from "bignumber.js";
import { SecurityMinimalIdentifier } from "../common/securities";

export type MarketInfoCompletions = {
  rates?: ExchangeRate[];
  quotes?: Quote[];
};
export type PositionTimelineInstance = {
  start: Date;
  end?: Date;
  positionId: SecurityMinimalIdentifier;
};
export type PositionTimeline = PositionTimelineInstance[];

export type SellSimulationClosedLot = {
  openDate: Date;
  openExchangeRate: BigNumber;
  price: BigNumber;
  quantity: BigNumber;
};

export type SellSimulation = {
  closedLots: SellSimulationClosedLot[];
};
