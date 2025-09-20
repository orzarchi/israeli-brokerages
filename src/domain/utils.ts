import { isArray, isPlainObject, map, mapValues } from "lodash";
import BigNumber from "bignumber.js";
import { ZERO } from "./consts";

export const mapValuesDeep = <T>(
  obj: T,
  fn: (value: unknown, key?: unknown) => unknown,
  key?: unknown
): unknown =>
  isArray(obj)
    ? map(obj, (innerObj, idx) => mapValuesDeep(innerObj, fn, idx))
    : isPlainObject(obj)
    ? mapValues(obj as Record<string, unknown>, (val, innerKey) =>
        mapValuesDeep(val, fn, innerKey)
      )
    : fn(obj, key);

export const isEmptyNumber = (num?: BigNumber) => {
  return !num || num.isNaN();
};

export const isEmptyNumberOrZero = (num?: BigNumber) => {
  return !num || num.isNaN() || num.isZero();
};

export const areNumbersClose = (
  num: BigNumber,
  num2: BigNumber,
  fractionTolerance: BigNumber = new BigNumber(0.1)
) => {
  return fractionTolerance.gte(num.minus(num2).div(num));
};

export const sumBigNumbers = (...numbers: BigNumber[]) => {
  return numbers.length === 0 ? ZERO : BigNumber.sum(...numbers);
};

export const hasEnglish = (str: string) => {
  return !!str?.match(/[a-zA-Z]/);
};

export const hasHebrew = (str: string) => {
  return !!str?.match(/[\u0590-\u05FF]/);
};

export function areSetsEqual<T>(set: Set<T>, otherSet: Set<T>) {
  if (set.size !== otherSet.size) {
    return false;
  }
  for (const a of set) {
    if (!otherSet.has(a)) {
      return false;
    }
  }
  return true;
}
