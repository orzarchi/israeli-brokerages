import _ from 'lodash';
import { areSetsEqual } from '@ordernet/common/utils';

// normalized exchange names using IB terminology (get from here https://www.interactivebrokers.com/en/index.php?f=1562)
export enum Exchange {
  /** euronext amsterdam */
  AEB = 'AEB',
  /** euronext ireland / Irish stock exchange */
  ASX = 'ASX',
  /** euronext milan/ Borsa Italiana / Formerly (EuroTLX) */
  BVME = 'BVME',
  /** Swiss Six */
  EBS = 'EBS',
  /** Direct Edge / BATS */
  EDGEA = 'EDGEA',
  /** Deutsche Boerse XETRA    */
  FRA = 'FRA',
  /** GETTEX (Operated by Munich Stock Exchange)  */
  GETTEX = 'GETTEX',
  /** Frankfurt Stock Exchange */
  FWB = 'FWB',
  /** london stock exchange */
  LSE = 'LSE',
  /** euronext paris */
  SBF = 'SBF',
  /** Tel aviv */
  TASE = 'TASE',
  /** Tokyo */
  TSE = 'TSE',
  /** Nasdaq Stock Exchange */
  NASDAQ = 'NASDAQ',
  /** New york Stock Exchange */
  NYSE = 'NYSE',
}

// Operating mics (get from here https://www.tradinghours.com/mic)
export const ExchangeMics: Record<Exchange, string> = {
  AEB: 'XAMS',
  ASX: 'XDUB',
  BVME: 'XMIL',
  EBS: 'XSWX',
  EDGEA: 'EDGA',
  FRA: 'XETR',
  GETTEX: 'XMUN',
  FWB: 'XFRA',
  SBF: 'XPAR',
  TSE: 'XJPX',
  NASDAQ: 'XNAS',
  NYSE: 'XNYS',
  TASE: 'XTAE',
  LSE: 'XLON',
};

const exchangeMicsByString = ExchangeMics as Record<string, string>;
const exchangeByMic = _.invert(ExchangeMics) as Record<string, Exchange>;

const collectExchangeIdentifiers = (value: string) => {
  const identifiers = new Set<string>();
  if (!value) {
    return identifiers;
  }

  const upperValue = value.toUpperCase();
  identifiers.add(upperValue);

  const mic = exchangeMicsByString[upperValue];
  if (mic) {
    identifiers.add(mic);
  }

  const normalizedExchange = exchangeByMic[upperValue];
  if (normalizedExchange) {
    identifiers.add(normalizedExchange);
    const normalizedMic = exchangeMicsByString[normalizedExchange];
    if (normalizedMic) {
      identifiers.add(normalizedMic);
    }
  }

  return identifiers;
};

export const ExchangeMicToExchange = exchangeByMic;

export const isSameExchange = (exchange: string, otherExchange: string) => {
  if (exchange === otherExchange) {
    return true;
  }

  const exchangeWithMic = collectExchangeIdentifiers(exchange);
  const otherExchangeWithMic = collectExchangeIdentifiers(otherExchange);

  return areSetsEqual(exchangeWithMic, otherExchangeWithMic);
};
