import {
  Activity, ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Banknote, Bell, Bike, Briefcase, Bus, Calculator, Calendar, CalendarDays, Car, ChartColumn, ChartPie, Check,
  ChevronLeft, ChevronRight, Cigarette, Circle, CircleCheck, Clapperboard, Clock, Cloud, CloudOff, Coffee, Coins, Copy, CreditCard, Database, Download, Ellipsis, Eye, EyeOff, Flag,
  Gift, GraduationCap, HeartPulse, History, House, Info, KeyRound, Landmark, Laptop, Layers, LayoutDashboard, LogOut, Mail, MapPin, Moon, Palette, Pencil, PiggyBank, Plane, Plus,
  Receipt, RefreshCw, Repeat, RotateCcw, Scale, Search, Settings, Shapes, Shield, ShoppingBag, ShoppingBasket, ShoppingCart, SkipForward, Smartphone, Sparkles, StickyNote, Store,
  Sun, List, Leaf, Wine, Flame, Lightbulb, Trophy, Tag, Target, Trash2, TrendingUp, TriangleAlert, Upload, User, Utensils, Wallet, Wifi, X, Zap, type LucideIcon
} from 'lucide-react';

/** Same short icon keys as the original artifact, mapped to Lucide components. */
const MAP: Record<string, LucideIcon> = {
  dash: LayoutDashboard, cal: CalendarDays, tx: ArrowLeftRight, bills: Receipt, budget: ChartPie, goal: Target, chart: ChartColumn, gear: Settings, palette: Palette, plus: Plus, x: X,
  left: ChevronLeft, right: ChevronRight, eye: Eye, eyeoff: EyeOff, calc: Calculator, wallet: Wallet, up: TrendingUp, in: ArrowDownLeft, out: ArrowUpRight, check: Check,
  checkc: CircleCheck, circle: Circle, trash: Trash2, edit: Pencil, search: Search, download: Download, upload: Upload, copy: Copy, bell: Bell, note: StickyNote, clock: Clock,
  repeat: Repeat, food: Utensils, bus: Bus, bag: ShoppingBag, home: House, zap: Zap, phone: Smartphone, wifi: Wifi, bank: Landmark, film: Clapperboard, health: HeartPulse,
  spark: Sparkles, shapes: Shapes, brief: Briefcase, laptop: Laptop, store: Store, gift: Gift, coins: Coins, shield: Shield, plane: Plane, car: Car, piggy: PiggyBank,
  card: CreditCard, cash: Banknote, menu: Ellipsis, sun: Sun, moon: Moon, warn: TriangleAlert, info: Info, undo: RotateCcw, history: History, grid: Calendar, flag: Flag,
  tag: Tag, pin: MapPin, db: Database, activity: Activity, skip: SkipForward, scale: Scale, arrowr: ArrowRight, layers: Layers, graduation: GraduationCap, user: User,
  cart: ShoppingCart, basket: ShoppingBasket, bike: Bike, cig: Cigarette, coffee: Coffee, logout: LogOut, cloud: Cloud, cloudoff: CloudOff, sync: RefreshCw, mail: Mail, key: KeyRound, leaf: Leaf, wine: Wine, flame: Flame, bulb: Lightbulb, trophy: Trophy, list: List
};
export function Ic({ k, className = '', style }: { k: string; className?: string; style?: React.CSSProperties }) {
  const C = MAP[k] || Circle;
  return <C className={'i ' + className} style={style} aria-hidden="true" />;
}
