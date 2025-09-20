import { BaseEvent } from "./events";
import FileTransaction from "../technical/FileTransaction";
import { ERROR_CODES } from "./enums";

export class OrdernetError extends Error {}

export class OrdernetReplayError extends OrdernetError {
  constructor(
    public errorVersion: number,
    public lastEvent?: BaseEvent,
    public innerException?: Error
  ) {
    super(innerException?.message ?? "Ordernet replay error");
    if (innerException) {
      this.stack = innerException.stack;
    }
  }
}

export class OrdernetUnsupportedEventError extends OrdernetError {
  constructor(public transaction: FileTransaction) {
    super(`Unhandled event\n ${JSON.stringify(transaction, null, 2)}`);
  }
}

const errorCodeToName: Record<ERROR_CODES, string> = Object.values(
  ERROR_CODES
).reduce((acc, code) => {
  acc[code] = code;
  return acc;
}, {} as Record<ERROR_CODES, string>);

export class IntegrityError extends Error {
  constructor(
    message: string,
    public errorCode: ERROR_CODES,
    public errorCodeArgument?: string
  ) {
    super(`${message}: ${errorCodeToName[errorCode] ?? errorCode}`);
  }
}
