import { ERROR_CODES } from "../domain/enums";

export class OrdernetFileLoadingError extends Error {
  constructor(public filename: string, public errorCode: ERROR_CODES) {
    super(`File loading error: (${filename}) ${errorCode}`);
  }
}
