const RUPEES = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

/** 12345 paise -> "₹123.45". `signed` adds "+" to credits (debits always
 * show "-"), for ledger amounts. */
export function formatPaise(paise: number, { signed = false }: { signed?: boolean } = {}): string {
  const text = RUPEES.format(Math.abs(paise) / 100);
  if (paise < 0) return `-${text}`;
  return signed && paise > 0 ? `+${text}` : text;
}
