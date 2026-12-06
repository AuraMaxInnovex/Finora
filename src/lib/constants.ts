import type { Cat, Preset, QuickSpend, Settings } from './types';

export const DEF_CATS: Cat[] = [
  { n: 'Food', i: 'food', c: '#f97316' }, { n: 'Travelling', i: 'bus', c: '#3b82f6' }, { n: 'Shopping', i: 'bag', c: '#ec4899' },
  { n: 'Rent', i: 'home', c: '#8b5cf6' }, { n: 'Electricity', i: 'zap', c: '#eab308' }, { n: 'Mobile recharge', i: 'phone', c: '#06b6d4' },
  { n: 'Internet', i: 'wifi', c: '#0ea5e9' }, { n: 'EMI and loans', i: 'bank', c: '#ef4444' }, { n: 'Entertainment', i: 'film', c: '#a855f7' },
  { n: 'Health', i: 'health', c: '#10b981' }, { n: 'Personal care', i: 'spark', c: '#f472b6' }, { n: 'Credit card bill', i: 'card', c: '#64748b' }, { n: 'Other', i: 'shapes', c: '#94a3b8' }
];
export const INC_SRC: Cat[] = [
  { n: 'Salary', i: 'brief', c: '#22c55e' }, { n: 'Freelancing', i: 'laptop', c: '#14b8a6' }, { n: 'Business income', i: 'store', c: '#0ea5e9' },
  { n: 'Bonuses', i: 'gift', c: '#eab308' }, { n: 'Other income', i: 'coins', c: '#84cc16' }
];
/** Paying a credit card bill. Not counted as new spending unless the user only logs the bill (settings.cardBillCounts). */
export const CARD_BILL = 'Credit card bill';
export const METHODS = ['Cash', 'UPI', 'Debit card', 'Credit card', 'Bank transfer', 'Other'];
export const NOTE_TAGS: [string, string, string, string][] = [
  ['plan', 'Plan', 'flag', '#8b5cf6'], ['travel', 'Travel', 'pin', '#3b82f6'], ['buy', 'To buy', 'bag', '#ec4899'],
  ['reminder', 'Reminder', 'bell', '#f59e0b'], ['personal', 'Personal', 'user', '#10b981'], ['money', 'Money plan', 'wallet', '#06b6d4']
];
export const ICON_CHOICES = ['shapes', 'food', 'bus', 'bag', 'home', 'zap', 'phone', 'wifi', 'bank', 'film', 'health', 'spark', 'gift', 'car', 'plane', 'graduation', 'card', 'coins', 'piggy', 'tag'];
export const GOAL_ICONS: [string, string][] = [['shield', '#22c55e'], ['phone', '#a855f7'], ['car', '#3b82f6'], ['plane', '#06b6d4'], ['bank', '#ef4444'], ['piggy', '#f59e0b'], ['graduation', '#8b5cf6'], ['home', '#14b8a6']];
export const ST_LABEL: Record<string, string> = { paid: 'Paid', completed: 'Completed', planned: 'Planned', pending: 'Pending', received: 'Received', expected: 'Expected' };
export const ST_COL: Record<string, string> = { paid: 'var(--pos)', completed: 'var(--pos)', received: 'var(--pos)', planned: 'var(--info)', pending: 'var(--warn)', expected: 'var(--warn)' };

export const QUICK_SPENDS: QuickSpend[] = [
  { id: 'q-flipkart-minutes', name: 'Flipkart Minutes', icon: 'cart', color: '#2874f0' },
  { id: 'q-zomato', name: 'Zomato', icon: 'food', color: '#e23744' },
  { id: 'q-zepto', name: 'Zepto', icon: 'basket', color: '#7b2ff7' },
  { id: 'q-blinkit', name: 'Blinkit', icon: 'zap', color: '#16a34a' },
  { id: 'q-rapido', name: 'Rapido', icon: 'bike', color: '#eab308' },
  { id: 'q-tea-snacks', name: 'Tea & snacks', icon: 'coffee', color: '#a16207' },
  { id: 'q-hungerbox', name: 'HungerBox', icon: 'food', color: '#f97316' },
  { id: 'q-weed', name: 'Weed', icon: 'leaf', color: '#22c55e' },
  { id: 'q-alcohol', name: 'Alcohol', icon: 'wine', color: '#be123c' }
];
/** Groups used by the insights and monthly report. */
export const FOOD_CATS = ['Food', 'Zomato', 'HungerBox', 'Tea & snacks'];
export const TRAVEL_CATS = ['Travelling', 'Rapido'];
export const GROCERY_CATS = ['Zepto', 'Blinkit', 'Flipkart Minutes'];
export const CIG_CAT: Cat = { n: 'Cigarettes', i: 'cig', c: '#78716c' };
export const PRESETS: Preset[] = [
  { id: 'p-waves', name: 'Waves', price: 100, category: 'Cigarettes' },
  { id: 'p-marlboro-advance', name: 'Marlboro Advance', price: 112, category: 'Cigarettes' }
];
export const QS_ICONS = ['cart', 'leaf', 'wine', 'coffee', 'food', 'basket', 'zap', 'bike', 'bag', 'coffee', 'car', 'bus', 'phone', 'gift', 'film', 'health', 'shapes'];
export const QS_COLORS = ['#2874f0', '#e23744', '#7b2ff7', '#16a34a', '#eab308', '#f97316', '#06b6d4', '#ec4899', '#64748b'];

export const DEF: Settings = {
  onboarded: false, name: '', opening: 0, openDate: '', currency: 'INR', theme: 'sunset', mode: 'auto', accent: '', reduce: false, tilt: true,
  dailyBudget: 450, budgetMode: 'fixed', monthlyBudget: 25000, weeklyBudget: 6000, catBudgets: {}, dayBudgets: {}, rollStart: '', monthReset: false, calShow: 'net',
  fixedCats: ['Rent', 'Electricity', 'Internet', 'EMI and loans'], customCats: [], customMethods: [], calcHist: [],
  quickSpends: QUICK_SPENDS, presets: PRESETS, rentId: '', noSpendTarget: 10, bgIntro: false, salaryId: '', cardBillCounts: false
};
