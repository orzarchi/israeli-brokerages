import { BaseEvent } from '../models/events';
import FileTransaction from '../../technical/models/FileTransaction';

export class OrdernetError extends Error {}

export class OrdernetReplayError extends OrdernetError {
  constructor(
    public errorVersion: number,
    public lastEvent?: BaseEvent,
    public innerException?: Error
  ) {
    super(innerException?.message ?? 'Ordernet replay error');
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
