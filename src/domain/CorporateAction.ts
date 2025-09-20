import BigNumber from "bignumber.js";
import { Currency } from "../common/types";
import { CorporateActionType } from "./enums";
import { SplitEvent, SymbolChangedEvent } from "./events";

export class CorporateAction {
  exchangeRate?: BigNumber;
  public timestamp: Date = new Date(0);
  public type!: CorporateActionType;
  public currency?: Currency;
  public symbol = "";
  public newSymbol?: string;
  public newIsin?: string;
  public splitFactor?: number;

  toEvent() {
    switch (this.type) {
      case CorporateActionType.SYMBOL_CHANGE: {
        if (!this.newSymbol) {
          throw new Error("Missing split factor");
        }

        const symbolChangedEvent = new SymbolChangedEvent(
          this.symbol,
          this.newSymbol,
          this.newIsin ?? ""
        );
        symbolChangedEvent.timestamp = this.timestamp;
        return symbolChangedEvent;
      }
      case CorporateActionType.SPLIT: {
        if (!this.splitFactor) {
          throw new Error("Missing split factor");
        }
        const splitEvent = new SplitEvent(this.symbol, this.splitFactor);
        splitEvent.timestamp = this.timestamp;
        return splitEvent;
      }
      default:
        throw new Error(`Unsupported corporate action type ${this.type}`);
    }
  }
}

export class CorporateActionsBySymbol {
  actions: CorporateAction[] = [];
}
