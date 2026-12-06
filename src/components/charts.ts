/** Hand-drawn SVG charts, ported unchanged. They draw at real pixel size into an element they own. */
import { esc } from './esc';
import { money } from '../lib/money';
import { sum } from '../lib/dates';

export interface Series { n: string; c: string; v: number[] }
function svgWrap(el: HTMLElement, inner: string) { el.innerHTML = `<svg viewBox="0 0 ${el.clientWidth} ${el.clientHeight}" role="img">${inner}</svg>`; }
function niceMax(v: number) { if (v <= 0) return 100; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
export function barChart(el: HTMLElement, labels: string[], series: Series[], opt: { line?: number; lineLabel?: string } = {}) {
  const W = el.clientWidth, H = el.clientHeight; if (W < 10) return;
  const pl = W < 520 ? 36 : 52, pb = 24, pt = 10, pr = 8;
  const mx = niceMax(Math.max(1, ...series.flatMap((s) => s.v), opt.line || 0)); const cw = (W - pl - pr) / labels.length, bw = Math.min(28, cw / (series.length + 1.2));
  let g = '';
  for (let i = 0; i <= 4; i++) { const y = pt + (H - pt - pb) * i / 4; g += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="ax" x="${pl - 6}" y="${y + 4}" text-anchor="end">${esc(money(mx * (1 - i / 4), { short: true }))}</text>`; }
  labels.forEach((l, i) => {
    const x0 = pl + cw * i + (cw - bw * series.length - (series.length - 1) * 3) / 2;
    series.forEach((s, j) => { const v = s.v[i] || 0, h = (H - pt - pb) * v / mx, x = x0 + j * (bw + 3);
      g += `<rect class="grow-y" style="animation-delay:${i * 40}ms" x="${x}" y="${H - pb - h}" width="${bw}" height="${Math.max(0, h)}" rx="${Math.min(6, bw / 3)}" fill="${s.c}" data-tip="${esc(l + ' · ' + s.n + ': ' + money(v))}"/>`; });
    if (W >= 360 || i % 2 === 0) g += `<text class="ax" x="${pl + cw * i + cw / 2}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`;
  });
  if (opt.line) { const y = H - pb - (H - pt - pb) * opt.line / mx; g += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="var(--warn)" stroke-dasharray="5 5" stroke-width="1.5"/>${W >= 420 ? `<text class="ax" x="${W - pr}" y="${y - 5}" text-anchor="end" fill="var(--warn)">${esc(opt.lineLabel || '')}</text>` : ''}`; }
  svgWrap(el, g);
}
export function lineChart(el: HTMLElement, labels: string[], vals: number[], id: string) {
  const W = el.clientWidth, H = el.clientHeight; if (W < 10 || !vals.length) return;
  const pl = W < 520 ? 36 : 52, pb = 24, pt = 12, pr = 10;
  const mn = Math.min(0, ...vals), mx = niceMax(Math.max(1, ...vals));
  const sy = (v: number) => pt + (H - pt - pb) * (mx - v) / (mx - mn || 1), sx = (i: number) => pl + (W - pl - pr) * (labels.length < 2 ? 0.5 : i / (labels.length - 1));
  let g = `<defs><linearGradient id="lg${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".35"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>`;
  for (let i = 0; i <= 4; i++) { const v = mx - (mx - mn) * i / 4, y = sy(v); g += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="ax" x="${pl - 6}" y="${y + 4}" text-anchor="end">${esc(money(v, { short: true }))}</text>`; }
  if (mn < 0) g += `<line x1="${pl}" x2="${W - pr}" y1="${sy(0)}" y2="${sy(0)}" stroke="var(--mute)" stroke-width="1"/>`;
  const pts = vals.map((v, i) => [sx(i), sy(v)]); const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  g += `<path d="${d}L${pts[pts.length - 1][0]} ${sy(Math.max(0, mn))}L${pts[0][0]} ${sy(Math.max(0, mn))}Z" fill="url(#lg${id})"/><path class="draw" d="${d}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round"/>`;
  const every = Math.ceil(labels.length / (W < 520 ? 5 : 9));
  pts.forEach((p, i) => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="${labels.length > 20 ? 2.5 : 4}" fill="${vals[i] < 0 ? 'var(--neg)' : 'var(--acc)'}" stroke="var(--bg)" stroke-width="2" data-tip="${esc(labels[i] + ': ' + money(vals[i]))}"/>`;
    if (i % every === 0 || (i === labels.length - 1 && labels.length < 10)) g += `<text class="ax" x="${p[0]}" y="${H - 6}" text-anchor="middle">${esc(labels[i])}</text>`; });
  svgWrap(el, g);
}
export interface Slice { n: string; v: number; c: string }
export function donutChart(el: HTMLElement, items: Slice[]) {
  const W = el.clientWidth, H = el.clientHeight; if (W < 10) return;
  const r = Math.min(W, H) / 2 - 6, cx = W / 2, cy = H / 2, tot = sum(items, (x) => x.v);
  if (!tot) { svgWrap(el, `<circle cx="${cx}" cy="${cy}" r="${r - 11}" fill="none" stroke="var(--line)" stroke-width="22"/><text x="${cx}" y="${cy + 4}" text-anchor="middle" class="ax">No spending</text>`); return; }
  let a = -Math.PI / 2, g = '';
  for (const it of items) {
    const da = 2 * Math.PI * it.v / tot; if (da <= 0) continue;
    const a2 = a + da - (items.length > 1 ? 0.02 : 0), R = r, ri = r - 22;
    const p = (ang: number, rr: number) => `${(cx + rr * Math.cos(ang)).toFixed(2)} ${(cy + rr * Math.sin(ang)).toFixed(2)}`; const lg = a2 - a > Math.PI ? 1 : 0;
    g += da >= 2 * Math.PI - 0.001 ? `<circle cx="${cx}" cy="${cy}" r="${r - 11}" fill="none" stroke="${it.c}" stroke-width="22" data-tip="${esc(it.n + ': ' + money(it.v))}"/>`
      : `<path d="M${p(a, R)}A${R} ${R} 0 ${lg} 1 ${p(a2, R)}L${p(a2, ri)}A${ri} ${ri} 0 ${lg} 0 ${p(a, ri)}Z" fill="${esc(it.c)}" data-tip="${esc(it.n + ': ' + money(it.v) + ' (' + Math.round(it.v / tot * 100) + '%)')}"/>`;
    a += da;
  }
  g += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" style="font-weight:800;font-size:15px;fill:var(--ink)">${esc(money(tot, { short: true }))}</text><text x="${cx}" y="${cy + 15}" text-anchor="middle" class="ax">total</text>`;
  svgWrap(el, g);
}
