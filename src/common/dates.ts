import { utcToZonedTime, zonedTimeToUtc } from "date-fns-tz";
import { ACCOUNT_TZ } from "../domain/consts";

export function convertToAccountTimeZone(date: Date): Date {
  return utcToZonedTime(date, ACCOUNT_TZ);
}

export function localizeInAccountTimeZone(date: Date): Date {
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === ACCOUNT_TZ) {
    return date;
  }

  return zonedTimeToUtc(
    new Date(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds()
    ),
    ACCOUNT_TZ
  );
}
