/** Formats integer centimes as Algerian dinars for a locale. */
export function payrollMoney(locale: string) {
  const format = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'DZD',
  });
  return (centimes: number) => format.format(centimes / 100);
}

/** Formats a plain number or percentage with at most two decimals. */
export function payrollNumber(locale: string) {
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return (value: number) => format.format(value);
}
