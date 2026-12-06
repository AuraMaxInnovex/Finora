export const CUR: Record<string, [string, string]> = {
  INR: ['Indian Rupee', 'en-IN'], USD: ['US Dollar', 'en-US'], EUR: ['Euro', 'en-IE'], GBP: ['British Pound', 'en-GB'], AED: ['UAE Dirham', 'en-AE'],
  SGD: ['Singapore Dollar', 'en-SG'], AUD: ['Australian Dollar', 'en-AU'], CAD: ['Canadian Dollar', 'en-CA'], JPY: ['Japanese Yen', 'ja-JP']
};
let code = 'INR';
let NF0: Intl.NumberFormat, NF2: Intl.NumberFormat;
export let CURSYM = '₹';
export function setCur(c: string) {
  code = CUR[c] ? c : 'INR';
  const loc = CUR[code][1];
  NF0 = new Intl.NumberFormat(loc, { style: 'currency', currency: code, maximumFractionDigits: 0 });
  NF2 = new Intl.NumberFormat(loc, { style: 'currency', currency: code, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  CURSYM = NF0.formatToParts(0).find((p) => p.type === 'currency')?.value || code;
}
setCur('INR');
export interface MoneyOpts { dec?: boolean; sign?: boolean; short?: boolean; int?: boolean }
/** Formats with the selected currency; Indian grouping (₹1,35,000) for INR. Negative numbers use a true minus sign. */
export function money(n: number, o: MoneyOpts = {}) {
  n = Number(n) || 0;
  const a = Math.abs(n);
  let s: string;
  if (o.short && a >= 1e4) {
    s = code === 'INR' && a >= 1e5
      ? CURSYM + (a / 1e5).toFixed(a >= 1e6 ? 0 : 1).replace(/\.0$/, '') + 'L'
      : CURSYM + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k';
  } else s = (o.dec || (a % 1 && !o.int) ? NF2 : NF0).format(a);
  if (o.sign) return (n > 0.004 ? '+' : n < -0.004 ? '−' : '') + s;
  return n < -0.004 ? '−' + s : s;
}
/** Parse user input like "1,35,000.50" or "₹ 400" */
export const num = (v: unknown) => {
  const n = parseFloat(String(v ?? '').replace(/[,\s₹$€£¥]/g, ''));
  return isFinite(n) ? n : NaN;
};
