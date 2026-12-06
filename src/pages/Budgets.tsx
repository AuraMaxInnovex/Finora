import { useApp } from '../app/ctx';
import { ui, useUI } from '../app/ui';
import { Bar, Banners, Count, Empty, Head, lvl } from '../components/common';
import { Ic } from '../components/Icon';
import { addD, addM, dim, mlabel, monday, sum, ym } from '../lib/dates';
import { isPaid } from '../lib/engine';
import { money } from '../lib/money';
import { openBudgets } from '../modals/forms';
import { A } from '../components/common';

export default function Budgets() {
  const { eng, set, t } = useApp();
  const u = useUI(), k = u.budM, cur = k === ym(t), mb = +set.monthlyBudget || 0, sp = eng.monthSpent(k), rem = mb - sp, p = mb ? sp / mb : 0;
  const elapsed = cur ? +t.slice(8) : k < ym(t) ? dim(k) : 0, left = dim(k) - elapsed + (cur ? 1 : 0), avgD = elapsed ? sp / elapsed : 0;
  const varSp = sp - sum(eng.monthTx(k).filter((x) => isPaid(x) && eng.isFixed(x.category)), (x) => x.amount);
  const proj = cur ? eng.fixedMonth(k) + (elapsed ? varSp / elapsed : 0) * dim(k) : k < ym(t) ? sp : eng.fixedMonth(k);
  const wk = monday(t), ws = eng.spentBetween(wk, addD(wk, 6)), wb = +set.weeklyBudget || 0, rt = eng.rollDay(t);
  const months = [-4, -3, -2, -1, 0, 1].map((i) => addM(ym(t), i));
  const limited = eng.cats().map((c) => ({ c, b: +(set.catBudgets || {})[c.n] || 0, s: eng.monthSpent(k, c.n) })).filter((x) => x.b || x.s);
  return <>
    <Head title="Budgets & limits" sub="You get a warning at 75% of a limit and an alert when you go over." right={<button className="btn p" onClick={openBudgets}><Ic k="edit" />Edit limits</button>} />
    <Banners />
    <div className="chips" style={{ marginBottom: 14 }}>{months.map((m) => <button key={m} className={'chip ' + (m === k ? 'on' : '')} onClick={() => ui.set({ budM: m })}>{mlabel(m, { month: 'short', year: 'numeric' })}</button>)}</div>
    <div className="grid g3">
      <div className="card span2 tilt"><div className="row" style={{ justifyContent: 'space-between' }}><div><div className="mute" style={{ fontWeight: 700, fontSize: 13 }}>Total budget · {mlabel(k)}</div><div style={{ font: '600 40px/1.1 var(--fs)' }}>{money(mb)}</div></div></div>
        <div className="grid g2 mt"><div className="card" style={{ background: 'color-mix(in srgb,var(--neg) 14%,transparent)', boxShadow: 'none' }}><div className="mute" style={{ fontWeight: 700 }}>Spent</div><div style={{ fontSize: 28, fontWeight: 800 }}><Count k="bs" v={sp} /></div></div>
          <div className="card" style={{ background: 'color-mix(in srgb,var(--pos) 14%,transparent)', boxShadow: 'none' }}><div className="mute" style={{ fontWeight: 700 }}>Remaining</div><div style={{ fontSize: 28, fontWeight: 800 }} className={rem < 0 ? 'neg' : ''}><Count k="br" v={rem} /></div></div></div>
        <Bar p={p} cls={lvl(p)} h={12} /><div className="mute" style={{ textAlign: 'center', fontSize: 13, marginTop: 6 }}>{Math.round(p * 100)}% of budget spent</div></div>
      <div className="card"><h3><Ic k="activity" />Pace</h3><div className="rb"><div className="r"><span>Average spending per day</span><b>{money(avgD)}</b></div><div className="r"><span>Expected by month end</span><b className={proj > mb ? 'neg' : ''}>{money(proj)}</b></div><div className="r"><span>Days left</span><b>{cur ? left : k > ym(t) ? dim(k) : 0}</b></div><div className="r tot"><span>Safe to spend per day</span><b>{cur && left > 0 ? money(Math.max(0, rem) / left) : '—'}</b></div></div>
        <p className="mute" style={{ fontSize: 12.5, marginBottom: 0 }}>Expected = this month's fixed costs + your average day-to-day spending × days in the month.</p></div>
    </div>
    <div className="grid g3 mt">
      <div className="card kpi"><div className="k"><span className="ic"><Ic k="cal" /></span>This week (Mon–Sun)</div><div className="v">{money(ws)} <small className="mute" style={{ fontSize: 14 }}>of {money(wb)}</small></div><Bar p={wb ? ws / wb : 0} cls={lvl(wb ? ws / wb : 0)} /><div className="s" style={{ marginTop: 6 }}>{wb - ws >= 0 ? money(wb - ws) + ' left' : money(ws - wb) + ' over'}</div></div>
      <div className="card kpi"><div className="k"><span className="ic"><Ic k="wallet" /></span>Daily allowance</div><div className="v">{money(eng.dayBudget(t))}</div><div className="s">{set.budgetMode === 'auto' ? `Auto: (monthly budget − ${money(eng.fixedMonth(ym(t)))} fixed costs) ÷ ${dim(ym(t))} days` : 'Same amount every day'}{rt ? ` · ${money(rt.avail)} available today` : ''}</div><A to="/settings" className="btn s mt">Rollover settings</A></div>
      <div className="card kpi"><div className="k"><span className="ic"><Ic k="bank" /></span>Fixed costs this month</div><div className="v">{money(eng.fixedMonth(k))}</div><div className="s">{(set.fixedCats || []).join(', ') || 'None'} · kept outside the daily allowance</div></div>
    </div>
    <div className="card mt"><h3><Ic k="tag" />Spending limits · {mlabel(k, { month: 'long' })}<button className="more" onClick={openBudgets}>Edit</button></h3>
      {limited.length ? limited.map(({ c, b, s }) => { const x = b ? s / b : 0; return <div className="li" key={c.n}><div className="ic" style={{ ['--c' as string]: c.c }}><Ic k={c.i} /></div><div className="t"><b>{c.n}</b>{b > 0 && <Bar p={x} cls={lvl(x)} />}
        <small style={{ marginTop: 4 }}>{money(s)} spent{b ? <> of {money(b)} · {x > 1 ? <span className="neg">{money(s - b)} over</span> : `${money(b - s)} left`}</> : ' · no limit set'}{x >= 0.75 && x <= 1 && <> · <span className="warnc">75%+ used</span></>}</small></div></div>; })
        : <Empty icon="tag">Set monthly limits for Food, Travel, Weed, Alcohol, Shopping and more with Edit limits.</Empty>}</div>
  </>;
}
