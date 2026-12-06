import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app/ctx';
import { openModal, toast, ui, useRoute } from '../app/ui';
import { Mh } from '../components/common';
import { Ic } from '../components/Icon';
import { ADV, ADV_DEFAULTS, advCalc, fmtN, pressKey, tryEval, type AdvState, type AdvTab } from '../lib/calc';
import { r2, today } from '../lib/dates';
import { money, num } from '../lib/money';
import { openDayBudget, openSavings } from './forms';
import { openTx } from './TxForm';

let advMem: AdvState = JSON.parse(JSON.stringify(ADV_DEFAULTS));
let exprMem = '';
export function openCalc(o: { pick?: (v: number) => void; start?: string } = {}) {
  openModal((close) => <Calculator close={close} pick={o.pick} start={o.start} />, { wide: true });
}
const KEYS: [string, string?][] = [['C', 'fn'], ['⌫', 'fn'], ['%', 'op'], ['÷', 'op'], ['7'], ['8'], ['9'], ['×', 'op'], ['4'], ['5'], ['6'], ['−', 'op'], ['1'], ['2'], ['3'], ['+', 'op'], ['00'], ['0'], ['.'], ['=', 'eq']];
const LABEL: Record<string, string> = { '⌫': 'Backspace', C: 'Clear', '÷': 'Divide', '×': 'Multiply', '−': 'Minus', '=': 'Equals' };

function Calculator({ close, pick, start }: { close: () => void; pick?: (v: number) => void; start?: string }) {
  const { store, set } = useApp();
  const path = useRoute();
  const [tab, setTab] = useState<'basic' | AdvTab>('basic');
  const [expr, setExpr] = useState(start && start !== '0' ? start : exprMem);
  const [adv, setAdv] = useState<AdvState>(advMem);
  const [pressed, setPressed] = useState('');
  useEffect(() => { exprMem = expr; }, [expr]);
  useEffect(() => { advMem = adv; }, [adv]);
  const H = (set.calcHist || []).slice().reverse();
  const result = useMemo(() => { if (tab === 'basic') { const v = tryEval(expr); return typeof v === 'number' ? v : null; } return r2(advCalc(tab, adv).main); }, [tab, expr, adv]);
  const press = (k: string) => {
    if (k === '=') {
      const v = tryEval(expr);
      if (typeof v === 'number') { store.saveSet({ calcHist: (set.calcHist || []).concat({ e: expr, r: v, t: Date.now() }).slice(-30) }); setExpr(String(v)); }
      else if (v === 'div0') toast('Cannot divide by zero', 'neg');
      return;
    }
    setExpr((e) => pressKey(e, k));
    setPressed(k); setTimeout(() => setPressed(''), 90);
  };
  useEffect(() => {
    if (tab !== 'basic') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches?.('input,textarea,select')) return;
      const map: Record<string, string> = { '*': '×', x: '×', '/': '÷', '-': '−', '+': '+', Enter: '=', '=': '=', Backspace: '⌫', Delete: 'C', '%': '%', '.': '.', ',': '.', '(': '(', ')': ')' };
      const k = /^[0-9]$/.test(e.key) ? e.key : map[e.key];
      if (!k) return;
      e.preventDefault(); press(k);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  const use = (kind: string) => {
    if (kind === 'copy') { navigator.clipboard.writeText(String(result)).then(() => toast('Result copied', 'pos'), () => toast('Copy was blocked. Select the number and copy it manually.', 'warn')); return; }
    if (!(result !== null && result > 0)) return;
    const amt = r2(result); close();
    const d = path === '/calendar' ? ui.get().sel || today() : today();
    if (kind === 'pick') pick?.(amt);
    else if (kind === 'expense' || kind === 'income') openTx({ type: kind, amount: amt, date: d });
    else if (kind === 'day') openDayBudget(d, amt);
    else openSavings(String(amt));
  };
  const ok = result !== null && result > 0;
  const a = tab !== 'basic' ? advCalc(tab, adv) : null;
  const pv = tryEval(expr);
  return <div id="calcbox">
    <Mh title={<><Ic k="calc" /> Calculator</>} close={close} />
    <div className="seg" style={{ marginBottom: 14 }}>{([['basic', 'Basic']] as [string, string][]).concat(Object.entries(ADV).map(([k, v]) => [k, v[0]])).map(([k, l]) =>
      <button type="button" key={k} className={tab === k ? 'on' : ''} data-ct={k} onClick={() => setTab(k as 'basic' | AdvTab)}>{l}</button>)}</div>
    <div className="calc"><div>
      {tab === 'basic' ? <>
        <div className="disp"><div className="ex" id="cex">{expr || '0'}</div><div className="rs" id="crs">{pv === 'div0' ? 'Cannot divide by 0' : pv === null ? (expr ? '…' : '0') : fmtN(pv)}</div></div>
        <div className="keys">{KEYS.map(([k, c]) => <button type="button" key={k} className={c || ''} data-key={k} aria-label={LABEL[k] || k} style={pressed === k ? { transform: 'translateY(2px)' } : undefined} onClick={() => press(k)}>{k}</button>)}</div>
      </> : <>
        <div className="fg">{ADV[tab][1].map(([k, l]) => <label className="f" key={k}>{l}<input className="in" inputMode="decimal" data-adv={k} defaultValue={String(adv[tab][k])} onChange={(e) => { const n = num(e.target.value); setAdv((s) => ({ ...s, [tab]: { ...s[tab], [k]: isNaN(n) ? 0 : n } })); }} /></label>)}</div>
        {a && <div className="advr" id="advres"><span className="mute" style={{ fontWeight: 600 }}>{a.label}</span><span className="big">{money(a.main, { dec: true })}</span>
          {a.lines.map(([l, x, u]) => <div className="row" key={l} style={{ justifyContent: 'space-between' }}><span className="mute">{l}</span><b>{u ? fmtN(Math.round(x * 100) / 100) + u : money(x, { dec: true })}</b></div>)}
          {tab === 'bud' && <button type="button" className="btn s mt" onClick={() => { store.saveSet({ monthlyBudget: Math.round(a.main) }); toast(`Monthly budget set to ${money(a.main)}`, 'pos'); }}>Use as my monthly budget</button>}</div>}
      </>}
      {pick && <button type="button" className="btn p" style={{ width: '100%', marginTop: 12 }} data-use="pick" disabled={!ok} onClick={() => use('pick')}><Ic k="check" />Use {ok ? money(result!, { dec: result! % 1 !== 0 }) : ''} in the form</button>}
      <div className="useb">
        <button type="button" className="btn s" data-use="expense" disabled={!ok} onClick={() => use('expense')}><Ic k="out" />Add as expense</button>
        <button type="button" className="btn s" data-use="income" disabled={!ok} onClick={() => use('income')}><Ic k="in" />Add as income</button>
        <button type="button" className="btn s" data-use="day" disabled={!ok} onClick={() => use('day')}><Ic k="cal" />Add to daily budget</button>
        <button type="button" className="btn s" data-use="goal" disabled={!ok} onClick={() => use('goal')}><Ic k="piggy" />Add to savings goal</button>
        <button type="button" className="btn s" data-use="copy" disabled={result === null} onClick={() => use('copy')} style={{ gridColumn: '1/-1' }}><Ic k="copy" />Copy result</button>
      </div></div>
      <div><div className="sec" style={{ marginTop: 0 }}><span>History</span>{H.length > 0 && <button type="button" className="btn s g" onClick={() => store.saveSet({ calcHist: [] })}>Clear</button>}</div>
        <div className="chist">{H.length ? H.map((h, i) => <div className="h" key={i} role="button" tabIndex={0} onClick={() => { setTab('basic'); setExpr(String(h.r)); }} onKeyDown={(e) => { if (e.key === 'Enter') { setTab('basic'); setExpr(String(h.r)); } }}><small>{h.e} =</small><b>{fmtN(h.r)}</b></div>)
          : <div className="mute" style={{ fontSize: 13 }}>Your calculations appear here.</div>}</div></div>
    </div>
  </div>;
}
