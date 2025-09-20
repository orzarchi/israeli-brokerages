declare module "currency-symbol-map" {
  export default function getSymbolFromCurrency(
    currencyCode: string
  ): string | undefined;
}
