import { PositionLot } from "./PositionLot";

export type OpenPositionLot = Pick<
  PositionLot,
  "price" | "quantity" | "timestamp" | "exchangeRate"
>;
