import BigNumber from 'bignumber.js';
import { Currency } from './types';

export const ACCOUNT_CURRENCY = 'ILS' as Currency;
export const ACCOUNT_TZ = 'Asia/Jerusalem';
export const ZERO = new BigNumber(0);
export const ONE = new BigNumber(1);
export const DEFAULT_DECIMAL_PLACES = 6;
export const MONEY_DECIMAL_PLACES = 6;
export const REPORT_DECIMAL_PLACES = 3;
export const ORDERNET_CALCULATION_NEW_VERSION_PRICE_CALCULATION = 4;
export const ORDERNET_CALCULATION_DECIMAL_PLACES = 2;
export const CURRENCY_CONVERSION_DECIMAL_PLACES = 8;
export const IB_IMPORT_DECIMAL_PLACES = 8;
export const CAPITAL_TAX = new BigNumber(0.25);
export const BOND_TAX = new BigNumber(0.15);
export const CORPORATE_BOND_TAX = new BigNumber(0.25);
export const ALL_PORTFOLIOS_ID = 'all';

export const DASHBOARD_MAX_REPORT_POINTS = 20;
export const FREE_PLAN_ALLOWED_MONTHS = 3;
export const FREE_PLAN_FAKE_PAST_MONTHS = 12;
