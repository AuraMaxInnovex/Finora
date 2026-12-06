export type TxType = 'expense' | 'income' | 'activity';
export type TxStatus = 'paid' | 'completed' | 'planned' | 'pending' | 'received' | 'expected';
export type Freq = 'daily' | 'weekly' | 'monthly' | 'custom';

/** One entry. Dates are local calendar dates as YYYY-MM-DD strings. */
export interface Tx {
  id: string;
  type: TxType;
  title: string;
  amount: number;
  category: string;
  date: string;
  time?: string;
  notes?: string;
  status: TxStatus;
  method?: string;
  /** Income only: the day it actually arrived (counts for the balance on this date). */
  recvDate?: string;
  /** Local date-time YYYY-MM-DDTHH:MM */
  remind?: string;
  remindDone?: boolean;
  /** Set when this entry is a paid/confirmed occurrence of a recurring rule. */
  recId?: string;
  occ?: string;
  demo?: boolean;
  createdAt?: number;
  updatedAt?: number;
  /** Only on generated (not yet paid) recurring occurrences; never stored. */
  virtual?: boolean;
}

export interface Rec {
  id: string;
  type: 'expense' | 'income';
  title: string;
  amount: number;
  category: string;
  method?: string;
  freq: Freq;
  every?: number;
  start: string;
  end?: string;
  active?: boolean;
  skips?: string[];
  notes?: string;
  demo?: boolean;
  created?: number;
  updatedAt?: number;
  createdAt?: number;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  date?: string;
  icon: string;
  color: string;
  hist?: { d: string; a: number }[];
  demo?: boolean;
  created?: number;
  updatedAt?: number;
  createdAt?: number;
}

export interface Note {
  id: string;
  date: string;
  text: string;
  tag: string;
  time?: string;
  remind?: string;
  remindDone?: boolean;
  done?: boolean;
  demo?: boolean;
  created?: number;
  updatedAt?: number;
  createdAt?: number;
}

export interface Cat { n: string; i: string; c: string }
/** A one-tap shortcut on the dashboard. Its name is also its category, so the monthly report can total it. */
export interface QuickSpend { id: string; name: string; icon: string; color: string }
/** A fixed-price item recorded with a single tap (e.g. Waves ₹100). */
export interface Preset { id: string; name: string; price: number; category: string }

export interface Settings {
  onboarded: boolean;
  name: string;
  opening: number;
  openDate: string;
  currency: string;
  theme: string;
  mode: 'auto' | 'dark' | 'light' | 'system';
  accent: string;
  reduce: boolean;
  tilt: boolean;
  dailyBudget: number;
  budgetMode: 'fixed' | 'auto';
  monthlyBudget: number;
  weeklyBudget: number;
  catBudgets: Record<string, number>;
  dayBudgets: Record<string, number>;
  rollStart: string;
  monthReset: boolean;
  calShow: 'net' | 'day';
  fixedCats: string[];
  customCats: Cat[];
  customMethods: string[];
  calcHist: { e: string; r: number; t: number }[];
  quickSpends: QuickSpend[];
  presets: Preset[];
  /** id of the recurring rule shown on the dashboard rent card ('' = no rent card) */
  rentId: string;
  /** Monthly goal for the No-Spend Challenge */
  noSpendTarget: number;
  /** set once the photo backgrounds have been switched on for an account created before they existed */
  bgIntro: boolean;
  /** id of the recurring income rule shown on the salary card ('' = none) */
  salaryId: string;
  /** false (default): card purchases are logged as you make them, so paying the card bill is not counted again */
  cardBillCounts: boolean;
}

export type Col = 'tx' | 'goals' | 'notes' | 'rec';
export interface Data {
  set: Settings;
  tx: Record<string, Tx>;
  goals: Record<string, Goal>;
  notes: Record<string, Note>;
  rec: Record<string, Rec>;
}
export type ColItem = { tx: Tx; goals: Goal; notes: Note; rec: Rec };
