import { useApp } from '../app/ctx';
import { Bar, confirmBox, Count, Empty, Head } from '../components/common';
import { Ic } from '../components/Icon';
import { fd, pd, sum } from '../lib/dates';
import { money } from '../lib/money';
import { openGoal, openGoalMoney } from '../modals/forms';

/** 3D-style progress ring: a tilted disc with a depth shadow and a glowing arc. */
function Ring({ p, c }: { p: number; c: string }) {
  const r = 34, C = 2 * Math.PI * r, v = Math.min(1, Math.max(0, p));
  return <svg className="ring" viewBox="0 0 90 90" aria-hidden="true">
    <ellipse cx="45" cy="80" rx="30" ry="6" fill="rgba(0,0,0,.28)" />
    <circle cx="45" cy="43" r={r} fill="none" stroke="color-mix(in srgb,var(--ink) 10%,transparent)" strokeWidth="9" />
    <circle className="ringarc" cx="45" cy="43" r={r} fill="none" stroke={c} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${C * v} ${C}`} transform="rotate(-90 45 43)" style={{ filter: `drop-shadow(0 0 6px ${c})` }} />
    <circle cx="45" cy="43" r="24" fill="color-mix(in srgb,var(--ink) 5%,transparent)" />
    <text x="45" y="48" textAnchor="middle" style={{ font: '800 15px var(--ff)', fill: 'var(--ink)' }}>{Math.round(p * 100)}%</text>
  </svg>;
}
export default function Goals() {
  const { store, eng, t } = useApp();
  const G = eng.goalsList(), sv = sum(G, (g) => g.saved), tg = sum(G, (g) => g.target);
  return <>
    <Head title="Savings Goals" sub="Progress = saved ÷ target × 100. Goal money is tracked separately from your available balance." right={<button className="btn p" onClick={() => openGoal()}><Ic k="plus" />Add goal</button>} />
    <div className="grid g2"><div className="card kpi tilt" style={{ ['--c' as string]: 'var(--pos)' }}><div className="k"><span className="ic"><Ic k="piggy" /></span>Saved</div><div className="v pos"><Count k="gs" v={sv} /></div></div>
      <div className="card kpi tilt" style={{ ['--c' as string]: 'var(--info)' }}><div className="k"><span className="ic"><Ic k="goal" /></span>Target</div><div className="v" style={{ color: 'var(--info)' }}><Count k="gt" v={tg} /></div><Bar p={tg ? sv / tg : 0} /></div></div>
    <div className="grid g2 mt">{G.length ? G.map((g) => { const p = g.target ? g.saved / g.target : 0, remA = Math.max(0, g.target - g.saved), now = pd(t);
      const mleft = g.date ? Math.max(1, (pd(g.date).getFullYear() - now.getFullYear()) * 12 + pd(g.date).getMonth() - now.getMonth()) : 0, won = p >= 1;
      return <div className={'card goal tilt ' + (won ? 'won' : '')} key={g.id}><Ring p={p} c={g.color || 'var(--acc)'} /><div>
        <div className="gt"><div><b>{g.name}</b><div className="mute" style={{ fontSize: 13 }}>{Math.round(p * 100)}% saved{won && <> · <span className="pos">Goal reached</span></>}{g.demo && <> <span className="pill demo">Demo</span></>}</div></div><div className="gv" style={{ color: g.color }}>{money(g.saved)}<small>/ {money(g.target)}</small></div></div>
        <Bar p={p} color={g.color} /><div className="row mute" style={{ justifyContent: 'space-between', fontSize: 12.5, marginTop: 8 }}><span><Ic k="flag" /> {money(remA)} remaining</span><span>{g.date ? fd(g.date, { month: 'short', year: 'numeric' }) : ''}</span></div>
        {!won && g.date && <div className="mute" style={{ fontSize: 12.5 }}>Save {money(remA / mleft)} a month to reach it on time</div>}
        <div className="row mt"><button className="btn s p" onClick={() => openGoalMoney(g.id, 1)}><Ic k="plus" />Add money</button><button className="btn s" onClick={() => openGoalMoney(g.id, -1)}>Withdraw</button>
          <button className="ib s" onClick={() => openGoal(g.id)} aria-label="Edit goal"><Ic k="edit" /></button>
          <button className="ib s" onClick={() => confirmBox('Delete this goal?', `${g.name} (${money(g.saved)} saved) will be removed. Your balance is not affected.`, [{ label: 'Delete', cls: 'd', run: () => store.del('goals', g.id) }])} aria-label="Delete goal"><Ic k="trash" /></button></div></div></div>; })
      : <div className="card span2"><Empty icon="goal">No goals yet. Add one: an emergency fund is a great start.</Empty></div>}</div>
  </>;
}
