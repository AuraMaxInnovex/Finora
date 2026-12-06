import { DEF_CATS, INC_SRC } from './constants';
import { addD, isDate, pad, today } from './dates';
import { num } from './money';
import type { Cat } from './types';

export interface Quick { date?: string; amount?: number; title?: string; category?: string }
/** Parses quick entries such as "Travelling 400 Dec 7", "food 120 tomorrow", "7th dec rent ₹5,000". */
export function parseQuick(s: string, cats: Cat[] = DEF_CATS, t = today()): Quick {
  const o: Quick = {};
  let str = ' ' + String(s).toLowerCase() + ' ';
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], y = t.slice(0, 4);
  for (const [w, n] of [['today', 0], ['tomorrow', 1], ['tmrw', 1], ['yesterday', -1]] as [string, number][])
    if (str.includes(' ' + w + ' ')) { o.date = addD(t, n); str = str.replace(' ' + w + ' ', ' '); }
  let mt = str.match(/\s(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s/);
  let dm: [number, number] | null = null;
  if (mt) dm = [+mt[1], MON.indexOf(mt[2])];
  else { mt = str.match(/\s(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s/); if (mt) dm = [+mt[2], MON.indexOf(mt[1])]; }
  if (dm && mt) {
    const d = `${y}-${pad(dm[1] + 1)}-${pad(Math.min(dm[0], 31))}`;
    if (isDate(d)) o.date = d;
    str = str.replace(mt[0], ' ');
  }
  const am = str.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)/);
  if (am) { o.amount = num(am[1]); str = str.replace(am[0], ' '); }
  const title = str.replace(/[–—\-:,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (title) {
    o.title = title.replace(/\b\w/g, (c) => c.toUpperCase());
    const first = title.split(' ')[0];
    const c = cats.find((c) => c.n.toLowerCase() === title || title.startsWith(c.n.toLowerCase().split(' ')[0]) || c.n.toLowerCase().startsWith(first))
      || INC_SRC.find((c) => c.n.toLowerCase().startsWith(first));
    if (c) o.category = c.n;
  }
  return o;
}
