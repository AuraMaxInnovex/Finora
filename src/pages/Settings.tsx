import { useContext, useRef, useState } from 'react';
import { SessionCtx, useApp } from '../app/ctx';
import { clearedCopy, demoOps, loadDemo, restoreCleared, safe } from '../app/actions';
import { askRefresh } from './Dashboard';
import { replaceRoute, toast, useRoute } from '../app/ui';
import { confirmBox, Head } from '../components/common';
import { Ic } from '../components/Icon';
import { ICON_CHOICES, METHODS, QS_COLORS, QS_ICONS } from '../lib/constants';
import { isDate, r2, today, uid } from '../lib/dates';
import { backupText, downloadText, parseBackup } from '../lib/files';
import { CUR, money, num } from '../lib/money';
import { palette, THEMES } from '../lib/themes';
import { openRent } from '../modals/forms';
import { PHOTOS } from '../components/Background';
import { exportCSV } from './Transactions';
import type { Preset, QuickSpend } from '../lib/types';

const TABS = [['general', 'General'], ['quick', 'My Daily Spends'], ['budget', 'Budget & rollover'], ['categories', 'Categories'], ['appearance', 'Themes'], ['data', 'Data & backup']] as const;
type Tab = typeof TABS[number][0];

export default function Settings() {
  const path = useRoute();
  const [tab, setTab] = useState<Tab>(path.endsWith('appearance') ? 'appearance' : 'general');
  const go = (t: Tab) => { setTab(t); replaceRoute(t === 'appearance' ? '/settings/appearance' : '/settings'); };
  return <>
    <Head title="Settings" />
    <div className="tabs"><div className="seg">{TABS.map(([v, l]) => <button key={v} className={tab === v ? 'on' : ''} onClick={() => go(v)}>{l}</button>)}</div></div>
    {tab === 'general' && <General />}{tab === 'quick' && <Quick />}{tab === 'budget' && <BudgetTab />}{tab === 'categories' && <Cats />}{tab === 'appearance' && <Appearance />}{tab === 'data' && <DataTab />}
  </>;
}
function General() {
  const { store, set, status } = useApp();
  const sess = useContext(SessionCtx);
  const [f, setF] = useState({ name: set.name, currency: set.currency, opening: String(set.opening), openDate: set.openDate }), [err, setErr] = useState('');
  return <div className="grid g2">
    <div className="card"><h3><Ic k="wallet" />Starting balance</h3><form className="fg" onSubmit={(e) => { e.preventDefault(); const op = num(f.opening); if (isNaN(op) || !isDate(f.openDate)) { setErr('Enter a valid starting balance and date.'); return; }
      store.saveSet({ name: f.name.trim(), currency: f.currency, opening: r2(op), openDate: f.openDate }); setErr(''); toast('Saved. Balance recalculated.', 'pos'); }}>
      <label className="f">Your name (optional)<input className="in" value={f.name} maxLength={40} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="f">Currency<select className="in" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{Object.entries(CUR).map(([c, [n]]) => <option key={c} value={c}>{c} · {n}</option>)}</select></label>
      <label className="f">Starting balance<input className="in" inputMode="decimal" value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} /></label>
      <label className="f">Starting date<input className="in" type="date" value={f.openDate} onChange={(e) => setF({ ...f, openDate: e.target.value })} /></label>
      <p className="mute full" style={{ fontSize: 13, margin: 0 }}>Available balance = starting balance + money received − money spent, counting entries on or after the starting date. Planned spending and expected money never change it.</p>
      <div className="full err">{err}</div><div className="full"><button className="btn p" type="submit"><Ic k="check" />Save</button></div></form></div>
    <div className="card"><h3><Ic k={status.mode === 'cloud' ? 'cloud' : 'db'} />Your data</h3>
      <p className="mute" style={{ fontSize: 13.5, marginTop: 0 }}>{status.mode === 'cloud' ? `Saved to your FINORA account${sess.email ? ` (${sess.email})` : ''} and on this device. Changes made offline are kept on this device and sent when you're back online.` : 'Saved on this device. Back up regularly from Data & backup.'}</p>
      {status.mode === 'cloud' && <p style={{ fontSize: 13.5 }}>{status.pending ? <span className="warnc">{status.pending} change{status.pending > 1 ? 's' : ''} waiting to sync{status.offline ? ' (offline)' : ''}</span> : <span className="pos">All changes synced</span>}</p>}
      {sess.signOut && <button className="btn" onClick={() => void sess.signOut!()}><Ic k="logout" />Sign out</button>}
      <h3 className="mt"><Ic k="bell" />Reminders</h3><p className="mute" style={{ fontSize: 13.5, margin: 0 }}>Reminders pop up inside FINORA while it's open and are listed on the dashboard.</p></div>
  </div>;
}
function Quick() {
  const { store, set, eng } = useApp();
  const rent = eng.rentStatus();
  const [qs, setQs] = useState<QuickSpend[]>(set.quickSpends || []);
  const [ps, setPs] = useState<(Preset & { priceS: string })[]>((set.presets || []).map((p) => ({ ...p, priceS: String(p.price) })));
  const [err, setErr] = useState('');
  const save = () => {
    const names = qs.map((q) => q.name.trim());
    if (names.some((n) => !n || n.length > 28)) { setErr('Every button needs a name (28 letters max).'); return; }
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) { setErr('Two buttons have the same name.'); return; }
    const pOut: Preset[] = [];
    for (const p of ps) { const pr = num(p.priceS); if (!p.name.trim() || !(pr > 0)) { setErr('Every one-tap item needs a name and a price above zero.'); return; } pOut.push({ id: p.id, name: p.name.trim(), price: r2(pr), category: p.category.trim() || 'Cigarettes' }); }
    store.saveSet({ quickSpends: qs.map((q) => ({ ...q, name: q.name.trim() })), presets: pOut }); setErr(''); toast('My Daily Spends updated', 'pos');
  };
  return <div className="grid g2">
    <div className="card"><h3><Ic k="zap" />Spend buttons (you type the amount)</h3>
      {qs.map((q, i) => <div className="qsrow" key={q.id}><span className="qi s" style={{ ['--c' as string]: q.color }}><Ic k={q.icon} /></span>
        <input className="in" value={q.name} maxLength={28} aria-label="Button name" onChange={(e) => setQs(qs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
        <select className="in" value={q.icon} aria-label="Icon" onChange={(e) => setQs(qs.map((x, j) => (j === i ? { ...x, icon: e.target.value } : x)))}>{QS_ICONS.map((k) => <option key={k}>{k}</option>)}</select>
        <input className="in" type="color" value={q.color} aria-label="Colour" style={{ padding: 4, width: 52 }} onChange={(e) => setQs(qs.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)))} />
        <button className="ib s" aria-label="Move up" disabled={i === 0} onClick={() => { const c = qs.slice(); [c[i - 1], c[i]] = [c[i], c[i - 1]]; setQs(c); }}><Ic k="up" /></button>
        <button className="ib s" aria-label="Remove" onClick={() => setQs(qs.filter((_, j) => j !== i))}><Ic k="trash" /></button></div>)}
      <button className="btn s mt" onClick={() => setQs(qs.concat({ id: 'q-' + uid().slice(0, 8), name: '', icon: 'bag', color: QS_COLORS[qs.length % QS_COLORS.length] }))}><Ic k="plus" />Add a button</button>
      <p className="mute" style={{ fontSize: 12.5 }}>Each button is also a category, so the monthly report totals it. Renaming a button keeps old entries under the old name.</p></div>
    <div className="card"><h3><Ic k="cig" />One-tap items (fixed price)</h3>
      {ps.map((p, i) => <div className="qsrow" key={p.id}><input className="in" value={p.name} placeholder="Name" aria-label="Item name" onChange={(e) => setPs(ps.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
        <input className="in" inputMode="decimal" value={p.priceS} aria-label="Price" style={{ maxWidth: 110 }} onChange={(e) => setPs(ps.map((x, j) => (j === i ? { ...x, priceS: e.target.value } : x)))} />
        <input className="in" value={p.category} aria-label="Category" style={{ maxWidth: 140 }} onChange={(e) => setPs(ps.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))} />
        <button className="ib s" aria-label="Remove" onClick={() => setPs(ps.filter((_, j) => j !== i))}><Ic k="trash" /></button></div>)}
      <button className="btn s mt" onClick={() => setPs(ps.concat({ id: 'p-' + uid().slice(0, 8), name: '', price: 0, priceS: '', category: 'Cigarettes' }))}><Ic k="plus" />Add a one-tap item</button>
      <h3 className="mt"><Ic k="home" />Monthly rent</h3><p className="mute" style={{ fontSize: 13.5, marginTop: 0 }}>{rent ? `${money(rent.rule.amount)} due on day ${+rent.due.slice(8)} · this month ${rent.paid ? 'paid' : 'pending'}` : 'No rent card.'}</p>
      <button className="btn s" onClick={openRent}><Ic k="edit" />{rent ? 'Change rent or due date' : 'Set up rent'}</button></div>
    <div className="full"><div className="err">{err}</div><button className="btn p" onClick={save}><Ic k="check" />Save changes</button></div>
  </div>;
}
function BudgetTab() {
  const { store, set, eng } = useApp();
  const [f, setF] = useState({ budgetMode: set.budgetMode, dailyBudget: String(set.dailyBudget), monthlyBudget: String(set.monthlyBudget), weeklyBudget: String(set.weeklyBudget), rollStart: set.rollStart }), [err, setErr] = useState('');
  return <div className="grid g2">
    <div className="card"><h3><Ic k="wallet" />Daily allowance</h3><form className="fg" onSubmit={(e) => { e.preventDefault(); const v: Record<string, number> = {};
      for (const x of ['dailyBudget', 'monthlyBudget', 'weeklyBudget'] as const) { const n = num(f[x]); if (isNaN(n) || n < 0) { setErr('Budgets must be zero or more.'); return; } v[x] = r2(n); }
      if (!isDate(f.rollStart)) { setErr('Choose a valid rollover start date.'); return; }
      store.saveSet({ ...v, budgetMode: f.budgetMode, rollStart: f.rollStart }); setErr(''); toast('Saved. Every day was recalculated.', 'pos'); }}>
      <label className="f full">How is the daily allowance set?<select className="in" value={f.budgetMode} onChange={(e) => setF({ ...f, budgetMode: e.target.value as 'fixed' | 'auto' })}><option value="fixed">The same amount every day</option><option value="auto">Automatically from the monthly budget</option></select></label>
      <label className="f">Daily allowance<input className="in" inputMode="decimal" value={f.dailyBudget} onChange={(e) => setF({ ...f, dailyBudget: e.target.value })} /></label>
      <label className="f">Monthly budget<input className="in" inputMode="decimal" value={f.monthlyBudget} onChange={(e) => setF({ ...f, monthlyBudget: e.target.value })} /></label>
      <label className="f">Weekly budget<input className="in" inputMode="decimal" value={f.weeklyBudget} onChange={(e) => setF({ ...f, weeklyBudget: e.target.value })} /></label>
      <label className="f">Rollover starts on<input className="in" type="date" value={f.rollStart} onChange={(e) => setF({ ...f, rollStart: e.target.value })} /></label>
      <p className="mute full" style={{ fontSize: 13, margin: 0 }}>Automatic: (monthly budget − this month's fixed costs) ÷ days in the month. You can still give any single day its own budget from the calendar.</p>
      <div className="full err">{err}</div><div className="full"><button className="btn p" type="submit"><Ic k="check" />Save</button></div></form></div>
    <div className="card"><h3><Ic k="repeat" />At the start of each month</h3><div className="grid">{([[false, 'Keep rolling over into the next month', 'Unused allowance (or overspending) keeps carrying forward.'], [true, 'Start fresh every month', 'Each month starts with no carry-forward.']] as const).map(([v, l, d]) =>
      <button key={l} className={'chip ' + (!!set.monthReset === v ? 'on' : '')} style={{ borderRadius: 14, padding: '12px 14px', textAlign: 'left', display: 'block' }} onClick={() => { store.saveSet({ monthReset: v }); toast(v ? 'Rollover starts fresh each month' : 'Rollover continues across months', 'pos'); }}><b style={{ display: 'block' }}>{l}</b><span className="mute" style={{ fontWeight: 500 }}>{d}</span></button>)}</div>
      <h3 className="mt"><Ic k="card" />Credit card</h3><p className="mute" style={{ fontSize: 13, marginTop: 0 }}>So the same money is never counted twice, tell FINORA how you log your card.</p>
      <div className="grid">{([[false, 'I log each card purchase as I make it', 'Paying the card bill later is recorded but not counted again (recommended).'], [true, 'I only log the card bill when I pay it', 'The bill payment counts as spending and comes off your balance.']] as const).map(([v, l, d]) =>
        <button key={l} className={'chip ' + (!!set.cardBillCounts === v ? 'on' : '')} style={{ borderRadius: 14, padding: '12px 14px', textAlign: 'left', display: 'block' }} onClick={() => store.saveSet({ cardBillCounts: v })}><b style={{ display: 'block' }}>{l}</b><span className="mute" style={{ fontWeight: 500 }}>{d}</span></button>)}</div>
      <h3 className="mt"><Ic k="bank" />Fixed costs (kept outside the daily allowance)</h3><p className="mute" style={{ fontSize: 13, marginTop: 0 }}>Big scheduled payments like rent would wipe out a daily allowance, so these count against the monthly budget and the balance only. Untick a category to count it in the daily allowance too.</p>
      <div className="chips">{eng.cats().map((c) => <button key={c.n} className={'chip ' + (eng.isFixed(c.n) ? 'on' : '')} onClick={() => { const s = new Set(set.fixedCats || []); if (s.has(c.n)) s.delete(c.n); else s.add(c.n); store.saveSet({ fixedCats: [...s] }); }}><Ic k={c.i} />{c.n}</button>)}</div></div>
  </div>;
}
function Cats() {
  const { store, set, eng } = useApp();
  const [n, setN] = useState(''), [c, setC] = useState('#14b8a6'), [i, setI] = useState('tag'), [m, setM] = useState(''), [err, setErr] = useState('');
  const custom = new Set((set.customCats || []).map((x) => x.n));
  return <div className="grid g2">
    <div className="card"><h3><Ic k="tag" />Spending categories</h3>
      {eng.cats().map((x) => <div className="li" key={x.n}><div className="ic" style={{ ['--c' as string]: x.c }}><Ic k={x.i} /></div><div className="t"><b>{x.n}</b><small>{custom.has(x.n) ? 'Your category' : 'Built in'}{eng.isFixed(x.n) ? ' · fixed cost' : ''}</small></div>
        {custom.has(x.n) && <button className="ib s" aria-label="Delete category" onClick={() => confirmBox(`Delete “${x.n}”?`, 'Existing entries keep this category name; it just leaves the picker.', [{ label: 'Delete', cls: 'd', run: () => store.saveSet({ customCats: (set.customCats || []).filter((y) => y.n !== x.n) }) }])}><Ic k="trash" /></button>}</div>)}
      <form className="fg mt" onSubmit={(e) => { e.preventDefault(); const nm = n.trim(); if (!nm || eng.cats().some((x) => x.n.toLowerCase() === nm.toLowerCase())) { setErr(nm ? 'That category already exists.' : 'Enter a name.'); return; }
        store.saveSet({ customCats: (set.customCats || []).concat({ n: nm, c, i }) }); setN(''); setErr(''); toast(`${nm} added`, 'pos'); }}>
        <label className="f">New category<input className="in" maxLength={28} value={n} onChange={(e) => setN(e.target.value)} placeholder="e.g. Pets" /></label><label className="f">Colour<input className="in" type="color" value={c} onChange={(e) => setC(e.target.value)} style={{ padding: 4 }} /></label>
        <div className="full chips">{ICON_CHOICES.map((k) => <button type="button" key={k} className={'chip ' + (i === k ? 'on' : '')} onClick={() => setI(k)} aria-label={k}><Ic k={k} /></button>)}</div>
        <div className="full err">{err}</div><div className="full"><button className="btn p" type="submit"><Ic k="plus" />Add category</button></div></form></div>
    <div className="card"><h3><Ic k="card" />Payment methods</h3>{eng.methods().map((x, j) => <div className="li" key={x}><div className="ic"><Ic k={x === 'Cash' ? 'cash' : x === 'UPI' ? 'phone' : x.includes('card') ? 'card' : 'bank'} /></div><div className="t"><b>{x}</b></div>
      {j >= METHODS.length && <button className="ib s" aria-label="Delete method" onClick={() => store.saveSet({ customMethods: (set.customMethods || []).filter((y) => y !== x) })}><Ic k="trash" /></button>}</div>)}
      <form className="row mt" onSubmit={(e) => { e.preventDefault(); const v = m.trim(); if (!v || eng.methods().includes(v)) return; store.saveSet({ customMethods: (set.customMethods || []).concat(v) }); setM(''); }}>
        <input className="in" value={m} onChange={(e) => setM(e.target.value)} placeholder="Add a method, e.g. Wallet" maxLength={24} style={{ flex: 1 }} /><button className="btn p" type="submit"><Ic k="plus" />Add</button></form></div>
  </div>;
}
function Appearance() {
  const { store, set } = useApp();
  return <>
    <div className="card"><h3><Ic k="palette" />Themes</h3><p className="mute" style={{ marginTop: 0, fontSize: 13.5 }}>Tap a theme to use it everywhere. Your choice is saved.</p>
      <div className="themes">{Object.entries(THEMES).map(([key, th]) => { const p = palette(key, th.m, ''); return (
        <button key={key} className={'th ' + (set.theme === key ? 'on' : '')} aria-pressed={set.theme === key} onClick={() => { store.saveSet({ theme: key, mode: 'auto', accent: '' }); toast(`${th.n} applied`, 'pos'); }}>
          <div className={'pv ' + (th.photo ? 'ph-' + th.photo : '')} style={th.photo ? { backgroundImage: `linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.25)),url(${PHOTOS[th.photo][0]})`, backgroundSize: 'cover', backgroundPosition: 'center' } : { background: p.bg }}><div className="sb" style={{ background: p.bg2, border: `1px solid ${p.line}` }} /><div className="mn"><div className="hc" style={{ background: `linear-gradient(135deg,${p.acc},${p.acc2})` }} /><div className="ln" style={{ background: p.ink, width: '70%' }} /><div className="ln" style={{ background: p.mute, width: '45%' }} />
            <div className="row" style={{ gap: 5 }}>{[p.acc, p.pos, p.neg].map((x) => <span key={x} style={{ width: 18, height: 18, borderRadius: 6, background: x }} />)}</div></div></div>
          <div className="nm"><span>{th.n}</span><span className="mute" style={{ fontSize: 12 }}>{th.photo ? 'Photo' : th.m === 'dark' ? 'Dark' : 'Light'}</span></div></button>); })}</div></div>
    <div className="grid g3 mt">
      <div className="card"><h3><Ic k="sun" />Light or dark</h3><div className="seg">{([['auto', 'Theme default'], ['dark', 'Dark'], ['light', 'Light'], ['system', 'Match device']] as const).map(([v, l]) => <button key={v} className={(set.mode || 'auto') === v ? 'on' : ''} onClick={() => store.saveSet({ mode: v })}>{l}</button>)}</div></div>
      <div className="card"><h3><Ic k="spark" />Accent colour</h3><div className="row"><input type="color" className="in" style={{ width: 64, padding: 4 }} value={set.accent || THEMES[set.theme]?.acc || '#7c5cff'} aria-label="Accent colour" onChange={(e) => store.saveSet({ accent: e.target.value })} />
        <div className="chips">{['#7c5cff', '#ec4899', '#10b981', '#06b6d4', '#f59e0b', '#ef4444'].map((c) => <button key={c} className="chip" aria-label={`Accent ${c}`} style={{ width: 34, padding: 0, background: c }} onClick={() => store.saveSet({ accent: c })} />)}</div><button className="btn s" onClick={() => store.saveSet({ accent: '' })}>Reset</button></div></div>
      <div className="card"><h3><Ic k="layers" />Motion & depth</h3><label className="check"><input type="checkbox" checked={!!set.reduce} onChange={(e) => store.saveSet({ reduce: e.target.checked })} />Reduce motion</label><label className="check mt"><input type="checkbox" checked={set.tilt !== false} onChange={(e) => store.saveSet({ tilt: e.target.checked })} />3D tilt on cards</label>
        <p className="mute" style={{ fontSize: 12.5, marginBottom: 0 }}>Your device's reduced-motion setting is always respected.</p></div>
    </div>
  </>;
}
function DataTab() {
  const { store, eng } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const nDemo = demoOps(store).length;
  const onFile = async (f: File) => {
    let data; try { data = parseBackup(JSON.parse(await f.text())); } catch (e) { toast(e instanceof Error && e.message.includes('FINORA') ? e.message : 'That file is not a valid FINORA backup.', 'neg'); return; }
    confirmBox('Restore this backup?', `${Object.keys(data.tx).length} transactions, ${Object.keys(data.goals).length} goals and ${Object.keys(data.rec).length} repeating payments. Everything currently here will be replaced.`,
      [{ label: 'Replace and restore', cls: 'd', run: () => { const r = store.replaceAll(data); toast(`Backup restored${r.skipped ? ` (${r.skipped} invalid entries skipped)` : ''}`, 'pos'); } }]);
  };
  return <div className="grid g2">
    <div className="card"><h3><Ic k="download" />Backup & export</h3><p className="mute" style={{ fontSize: 13.5, marginTop: 0 }}>A backup is one file with everything: settings, transactions, repeating payments, goals and notes. Backups from the Claude artifact version of FINORA restore here too.</p>
      <div className="row"><button className="btn p" onClick={() => { void downloadText(`finora-backup-${today()}.json`, backupText(store.data), 'application/json').then((ok) => ok && toast('Backup saved', 'pos')); }}><Ic k="download" />Download backup</button>
        <button className="btn" onClick={() => navigator.clipboard.writeText(backupText(store.data)).then(() => toast('Backup copied', 'pos'), () => toast('Copy was blocked; use Download backup.', 'warn'))}><Ic k="copy" />Copy backup</button>
        <button className="btn" onClick={() => exportCSV(eng, 'all')}><Ic k="download" />Export all as CSV</button></div>
      <h3 className="mt"><Ic k="upload" />Restore</h3><p className="mute" style={{ fontSize: 13.5, marginTop: 0 }}>Replace everything here with a FINORA backup file.</p>
      <button className="btn" onClick={() => fileRef.current?.click()}><Ic k="upload" />Choose backup file</button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onFile(f); }} /></div>
    <div className="card"><h3><Ic k="spark" />Demo data</h3><p className="mute" style={{ fontSize: 13.5, marginTop: 0 }}>{nDemo ? `${nDemo} demo entries are marked with a Demo badge. Clearing them keeps everything you added yourself.` : 'No demo data. You can load a sample month to explore.'}</p>
      {nDemo ? <button className="btn d" onClick={() => confirmBox('Clear demo data?', `${nDemo} demo entries will be deleted. Everything you added yourself stays. The daily rollover restarts from today.`, [{ label: 'Clear demo data', cls: 'd', run: () => { store.saveSet({ rollStart: today(), dayBudgets: {} }); store.bulk(demoOps(store)); toast('Demo data cleared', 'pos'); } }])}><Ic k="trash" />Clear demo data</button>
        : <button className="btn" onClick={() => safe(() => loadDemo(store))}><Ic k="spark" />Load demo data</button>}
      <h3 className="mt"><Ic k="sync" />Refresh (start fresh)</h3><p className="mute" style={{ fontSize: 13.5, marginTop: 0 }}>Clear every entry and setting and start again from the welcome screen. Your background stays.</p>
      <div className="row"><button className="btn d" onClick={() => askRefresh(store)}><Ic k="sync" />Refresh – clear everything</button>
        {clearedCopy(store) && <button className="btn" onClick={() => restoreCleared(store)}><Ic k="undo" />Bring back cleared data ({new Date(clearedCopy(store)!.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })})</button>}</div></div>
  </div>;
}
