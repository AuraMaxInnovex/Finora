/**
 * End-to-end checks on the production build in local mode (no Supabase configured).
 * They repeat the original artifact's checks and cover the daily-spends features.
 */
import { expect, test, type Page } from '@playwright/test';

const bal = async (p: Page) => (await p.locator('.hero .bal').innerText()).trim();
async function onboard(p: Page, opts: { demo?: boolean; rent?: string; due?: string } = {}) {
  await p.goto('/');
  await p.getByRole('heading', { name: 'Welcome to FINORA' }).waitFor();
  await p.locator('input[name=opening]').fill('37000');
  if (opts.rent !== undefined) await p.getByLabel('Monthly rent (leave empty if none)').fill(opts.rent);
  if (opts.due) await p.getByLabel('Rent due on day').fill(opts.due);
  if (opts.demo) await p.locator('input[name=demo]').check();
  await p.getByRole('button', { name: 'Start using FINORA' }).click();
  await p.locator('.hero .bal').waitFor();
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

test('balance rules: demo, paid vs planned, income, edit, delete', async ({ page: p }) => {
  await onboard(p, { demo: true, rent: '' });
  await expect.poll(() => bal(p)).toBe('₹36,000.00'); // 37,000 − today's 400 + 100 + 500
  // paid expense via Quick Add
  await p.locator('#fab').click(); await p.locator('#fmenu').getByRole('button', { name: 'Add expense' }).click();
  await p.locator('#txf input[name=amount]').fill('250'); await p.locator('#txf input[name=title]').fill('Coffee beans');
  await p.locator('#txf button[type=submit]').click();
  await expect.poll(() => bal(p)).toBe('₹35,750.00');
  // planned future expense via quick entry does not touch the balance
  await p.locator('#fab').click(); await p.locator('#fmenu').getByRole('button', { name: 'Add expense' }).click();
  await p.locator('#qk').fill('Travelling 400 Dec 31');
  await expect(p.locator('#txf input[name=amount]')).toHaveValue('400');
  await p.locator('#txf button[type=submit]').click();
  await expect.poll(() => bal(p)).toBe('₹35,750.00');
  // income received adds, expected does not
  await p.locator('#fab').click(); await p.locator('#fmenu').getByRole('button', { name: 'Add income' }).click();
  await p.locator('#txf input[name=amount]').fill('30000'); await p.locator('#txf button[type=submit]').click();
  await expect.poll(() => bal(p)).toBe('₹65,750.00');
  await p.locator('#fab').click(); await p.locator('#fmenu').getByRole('button', { name: 'Add income' }).click();
  await p.locator('#txf input[name=amount]').fill('5000'); await p.locator('#txf [data-v=expected]').click(); await p.locator('#txf button[type=submit]').click();
  await expect.poll(() => bal(p)).toBe('₹65,750.00');
  // edit then delete from Transactions
  await p.getByRole('link', { name: 'Transactions' }).first().click();
  await p.locator('#fq').fill('Coffee');
  await p.locator('.card .li').first().getByRole('button', { name: 'Edit' }).click();
  await p.locator('#txf input[name=amount]').fill('300'); await p.locator('#txf button[type=submit]').click();
  await p.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect.poll(() => bal(p)).toBe('₹65,700.00');
  await p.getByRole('link', { name: 'Transactions' }).first().click(); await p.locator('#fq').fill('Coffee');
  await p.locator('.card .li').first().getByRole('button', { name: 'Delete' }).click();
  await p.locator('.modal').getByRole('button', { name: 'Delete', exact: true }).click();
  await p.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect.poll(() => bal(p)).toBe('₹66,000.00');
  // survives a reload
  await p.reload(); await expect.poll(() => bal(p)).toBe('₹66,000.00');
});

test('my daily spends: two-click spend, one-tap presets, undo, daily list and report', async ({ page: p }) => {
  await onboard(p, { rent: '' });
  await expect.poll(() => bal(p)).toBe('₹37,000.00');
  await p.getByRole('button', { name: 'Add Zomato spending' }).click();
  await p.getByLabel('Amount spent on Zomato').fill('180');
  await p.getByRole('button', { name: /Save ₹180/ }).click();
  await expect.poll(() => bal(p)).toBe('₹36,820.00');
  await p.getByRole('button', { name: 'Add Flipkart Minutes spending' }).click();
  await p.getByLabel('Amount spent on Flipkart Minutes').fill('250'); await p.keyboard.press('Enter');
  await p.getByRole('button', { name: 'Record Waves ₹100' }).click();
  await p.getByRole('button', { name: 'Record Marlboro Advance ₹112' }).click();
  await p.getByRole('button', { name: 'Add Rapido spending' }).click();
  await p.getByLabel('Amount spent on Rapido').fill('85'); await p.keyboard.press('Enter');
  await expect.poll(() => bal(p)).toBe('₹36,273.00'); // 37,000 − 180 − 250 − 100 − 112 − 85
  // daily list shows the 5 entries and total 727
  const day = p.locator('.card', { hasText: 'Spends by day' });
  await expect(day.locator('.li')).toHaveCount(5);
  await expect(day.locator('.daytot')).toContainText('₹727');
  // report rows
  const rep = p.locator('.card', { hasText: 'Where my money went' }).first();
  await expect(rep.locator('.brow', { hasText: 'Cigarettes' })).toContainText('₹212');
  await expect(rep.locator('.brow', { hasText: 'Zomato' })).toContainText('₹180');
  // edit from the daily list recalculates
  await day.locator('.li', { hasText: 'Rapido' }).getByRole('button', { name: 'Edit' }).click();
  await p.locator('#txf input[name=amount]').fill('100'); await p.locator('#txf button[type=submit]').click();
  await expect.poll(() => bal(p)).toBe('₹36,258.00');
  // weed & alcohol via Quick Add
  await p.locator('#fab').click(); await p.locator('#fmenu').getByRole('button', { name: 'Add weed spending' }).click();
  await p.getByLabel('Amount spent on Weed').fill('300'); await p.keyboard.press('Enter');
  await expect.poll(() => bal(p)).toBe('₹35,958.00');
  await expect(p.locator('.card', { hasText: 'MY SPENDING INSIGHTS' })).toContainText('Weed');
  // undo from the toast
  await p.getByRole('button', { name: 'Record Waves ₹100' }).click();
  await expect.poll(() => bal(p)).toBe('₹35,858.00');
  await p.locator('.toast', { hasText: 'Waves' }).last().getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => bal(p)).toBe('₹35,958.00');
});

test('rent: pending, paid once, undo, edit amount and due day', async ({ page: p }) => {
  const d = new Date().getDate();
  await onboard(p, { rent: '5500', due: String(d) }); // due today
  const rent = p.locator('.card.rent');
  await expect(rent).toContainText('₹5,500'); await expect(rent).toContainText('PENDING');
  await rent.getByRole('button', { name: 'Mark rent as paid' }).click();
  await expect.poll(() => bal(p)).toBe('₹31,500.00');
  await expect(rent).toContainText('PAID');
  await p.reload(); await expect.poll(() => bal(p)).toBe('₹31,500.00'); // not deducted again on reload
  await p.getByRole('link', { name: 'Calendar' }).first().click(); await p.getByRole('link', { name: 'Dashboard' }).first().click();
  await expect.poll(() => bal(p)).toBe('₹31,500.00');
  await p.locator('.card.rent').getByRole('button', { name: 'Undo paid' }).click();
  await expect.poll(() => bal(p)).toBe('₹37,000.00');
  await p.locator('.card.rent').getByRole('button', { name: 'Edit' }).click();
  await p.getByLabel('Rent amount').fill('6000'); await p.locator('.modal').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(p.locator('.card.rent')).toContainText('₹6,000');
  await p.locator('.card.rent').getByRole('button', { name: 'Mark rent as paid' }).click();
  await expect.poll(() => bal(p)).toBe('₹31,000.00');
});

test('calendar rollover maths, heatmap, navigation, views', async ({ page: p }) => {
  await onboard(p, { demo: true, rent: '' });
  await p.getByRole('link', { name: 'Calendar' }).first().click();
  const t = today(), td = new Date();
  if (td.getDate() > 2) {
    const ds = (n: number) => { const x = new Date(td); x.setDate(x.getDate() - n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    const read = async (d: string) => { await p.locator(`.d[data-d="${d}"]`).click(); const txt = await p.locator('#daypanel .rb').innerText(); return txt.split('\n').filter((l) => l.includes('₹')).map((l) => Number(l.split('₹').pop()!.replace(/,/g, '')) * (/[−-]₹/.test(l) ? -1 : 1)); };
    const a = await read(ds(2)), b = await read(ds(1));
    expect(a[0] + a[1]).toBeCloseTo(a[2]); expect(a[2] - a[3]).toBeCloseTo(a[4]); expect(b[1]).toBeCloseTo(a[4]);
  }
  await expect(p.locator('.d.hp, .d.hn').first()).toBeVisible();
  const t0 = await p.locator('.calbar h2').innerText();
  await p.getByRole('button', { name: 'Next' }).click(); const t1 = await p.locator('.calbar h2').innerText();
  expect(t1).not.toBe(t0);
  await p.getByRole('button', { name: 'Today', exact: true }).click();
  await p.getByRole('button', { name: 'Week' }).click(); await expect(p.locator('.wcol')).toHaveCount(7);
  await p.getByRole('button', { name: 'Day', exact: true }).click(); await expect(p.locator('.tl').first()).toBeVisible();
  void t;
});

test('calculator → expense, EMI, no-spend, goals, themes, pages', async ({ page: p }) => {
  await onboard(p, { rent: '' });
  await p.locator('.calcfab').click();
  for (const k of ['3', '0', '0', '+', '1', '5', '0']) await p.locator(`.keys [data-key="${k}"]`).click();
  await p.locator('.keys [data-key="="]').click(); await expect(p.locator('#cex')).toHaveText('450');
  for (const k of ['+', '1', '0', '%']) await p.locator(`.keys [data-key="${k}"]`).click();
  await expect(p.locator('#crs')).toHaveText('495');
  await p.locator('.keys [data-key="C"]').click(); for (const k of ['4', '5', '0']) await p.locator(`.keys [data-key="${k}"]`).click();
  await p.locator('[data-use=expense]').click(); await expect(p.locator('#txf input[name=amount]')).toHaveValue('450');
  await p.locator('#txf button[type=submit]').click(); await expect.poll(() => bal(p)).toBe('₹36,550.00');
  await p.locator('.calcfab').click(); await p.locator('[data-ct=emi]').click(); await expect(p.locator('#advres .big')).toContainText('16,016');
  await p.keyboard.press('Escape');
  await expect(p.locator('.card', { hasText: 'NO-SPEND CHALLENGE' })).toBeVisible();
  await p.getByRole('link', { name: 'Savings Goals' }).first().click();
  await p.getByRole('button', { name: 'Add goal' }).click(); await p.getByPlaceholder('Emergency fund, new phone, travel…').fill('Phone');
  await p.getByLabel('Target amount').fill('1000'); await p.getByRole('button', { name: 'Save goal' }).click();
  await p.getByRole('button', { name: 'Add money' }).click(); await p.locator('.modal input').first().fill('1000'); await p.locator('.modal button[type=submit]').click();
  await expect(p.locator('.goal.won')).toHaveCount(1);
  for (const [link, h] of [['Bills', 'Bills'], ['Budgets', 'Budgets & limits'], ['Analytics', 'Analytics'], ['Settings', 'Settings']]) {
    await p.getByRole('link', { name: link }).first().click(); await expect(p.locator('main h1')).toContainText(h);
  }
  await p.getByRole('button', { name: 'Themes' }).click();
  await p.getByRole('button', { name: /Cosmic Galaxy/ }).click();
  await expect(p.locator('body')).toHaveClass(/photo/);
  await p.getByRole('button', { name: /Luxury White/ }).click();
  await expect(p.locator('body')).toHaveClass(/light/);
  await p.reload(); await expect(p.locator('body')).toHaveClass(/light/);
  await p.getByRole('link', { name: 'Analytics' }).first().click();
  const dl = p.waitForEvent('download'); await p.getByRole('button', { name: /Export CSV/ }).click(); expect((await dl).suggestedFilename()).toMatch(/finora-report-.*\.csv/);
});

test('@mobile fits a phone screen and quick spend works', async ({ page: p }) => {
  await onboard(p, { rent: '' });
  for (const path of ['/', '/calendar', '/transactions', '/bills', '/budgets', '/goals', '/analytics', '/settings']) {
    await p.goto(path); await p.locator('main h1').waitFor();
    const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(w, path).toBeLessThanOrEqual(0);
  }
  await p.goto('/');
  await p.getByRole('button', { name: 'Add Zepto spending' }).click(); await p.getByLabel('Amount spent on Zepto').fill('99'); await p.keyboard.press('Enter');
  await expect.poll(() => bal(p)).toBe('₹36,901.00');
  await expect(p.locator('.bnav')).toBeVisible();
  await expect(p.locator('#fab')).toBeHidden();                       // nothing floats over the page on a phone
  await p.locator('.bnav').getByRole('button', { name: 'Quick add' }).click();
  await p.locator('#fmenu').getByRole('button', { name: 'Add alcohol spending' }).click();
  await p.getByLabel('Amount spent on Alcohol').fill('400'); await p.keyboard.press('Enter');
  await expect.poll(() => bal(p)).toBe('₹36,501.00');
});

test('salary card and one-line quick add', async ({ page: p }) => {
  const d = new Date().getDate();
  await p.goto('/');
  await p.getByRole('heading', { name: 'Welcome to FINORA' }).waitFor();
  await p.locator('input[name=opening]').fill('2000');
  await p.getByLabel('Monthly rent (leave empty if none)').fill('');
  await p.getByLabel('Monthly salary (optional)').fill('35000'); await p.getByLabel('Payday').fill(String(d));
  await p.getByRole('button', { name: 'Start using FINORA' }).click();
  const sal = p.locator('.card.sal');
  await expect(sal).toContainText('EXPECTED'); await expect.poll(() => bal(p)).toBe('₹2,000.00');
  await sal.getByRole('button', { name: 'Salary received' }).click();
  await expect.poll(() => bal(p)).toBe('₹37,000.00'); await expect(sal).toContainText('RECEIVED');
  await p.getByLabel('Amount spent').fill('120'); await p.getByLabel('Spent on').selectOption('Tea & snacks'); await p.keyboard.press('Enter');
  await expect.poll(() => bal(p)).toBe('₹36,880.00');
  await expect(sal).toContainText('₹120'); await expect(sal).toContainText('₹34,880');
  await p.reload(); await expect.poll(() => bal(p)).toBe('₹36,880.00'); await expect(p.locator('.card.sal')).toContainText('RECEIVED');
});

test('refresh clears everything, with undo', async ({ page: p }) => {
  await onboard(p, { rent: '5500', due: '1' });
  await p.getByRole('button', { name: 'Record Waves ₹100' }).click();
  await expect.poll(() => bal(p)).toBe('₹36,900.00');
  await p.goto('/settings'); await p.getByRole('button', { name: 'Data & backup' }).click(); await p.getByRole('button', { name: 'Refresh – clear everything' }).click();
  await p.locator('.modal').getByRole('button', { name: 'Clear everything' }).click();
  await expect(p.getByRole('heading', { name: 'Welcome to FINORA' })).toBeVisible();
  await p.locator('.toast', { hasText: 'Everything cleared' }).getByRole('button', { name: 'Undo' }).click();
  await expect(p.getByRole('heading', { name: 'Welcome to FINORA' })).toBeHidden();
  await p.goto('/'); await expect.poll(() => bal(p)).toBe('₹36,900.00');
  await expect(p.locator('.card.rent')).toContainText('₹5,500');
  // clear for real and start again
  await p.goto('/settings'); await p.getByRole('button', { name: 'Data & backup' }).click(); await p.getByRole('button', { name: 'Refresh – clear everything' }).click();
  await p.locator('.modal').getByRole('button', { name: 'Clear everything' }).click();
  await expect(p.locator('.toast', { hasText: 'Everything cleared' })).toHaveCount(1);
  await p.locator('.toast', { hasText: 'Everything cleared' }).getByRole('button', { name: 'Dismiss message' }).click();
  await expect(p.locator('.toast', { hasText: 'Everything cleared' })).toHaveCount(0);
  await p.locator('input[name=opening]').fill('1000'); await p.getByLabel('Monthly rent (leave empty if none)').fill('');
  await p.getByRole('button', { name: 'Start using FINORA' }).click();
  await p.goto('/'); await expect.poll(() => bal(p)).toBe('₹1,000.00');
  await expect(p.locator('.card', { hasText: 'Spends by day' }).locator('.li')).toHaveCount(0);
  await expect(p.locator('.card.rent')).toContainText('No rent set up');
  await p.reload(); await expect.poll(() => bal(p)).toBe('₹1,000.00');
});

test('welcome box can be closed, and money fields refuse letters', async ({ page: p }) => {
  await p.goto('/');
  await p.getByRole('heading', { name: 'Welcome to FINORA' }).waitFor();
  await p.locator('input[name=opening]').pressSequentially('sd5,0d0');
  await expect(p.locator('input[name=opening]')).toHaveValue('5,00');
  await p.getByRole('button', { name: 'Close and start with ₹0' }).click();
  await expect(p.getByRole('heading', { name: 'Welcome to FINORA' })).toBeHidden();
  await expect.poll(() => bal(p)).toBe('₹0.00');
  await p.reload(); await expect.poll(() => bal(p)).toBe('₹0.00');
  await expect(p.getByRole('heading', { name: 'Welcome to FINORA' })).toBeHidden();
});

test('the cleared message closes by itself and never stacks', async ({ page: p }) => {
  await onboard(p, { rent: '' });
  for (let i = 0; i < 2; i++) {
    await p.goto('/settings'); await p.getByRole('button', { name: 'Data & backup' }).click(); await p.getByRole('button', { name: 'Refresh – clear everything' }).click();
    await p.locator('.modal').getByRole('button', { name: 'Clear everything' }).click();
    await p.getByRole('button', { name: 'Close and start with ₹0' }).click();
  }
  await expect(p.locator('.toast', { hasText: 'Everything cleared' })).toHaveCount(1);
  await expect(p.locator('.toast', { hasText: 'Everything cleared' })).toHaveCount(0, { timeout: 12000 });
});

test('credit card bill is not counted twice; ₹0 rows hidden; one alert line', async ({ page: p }) => {
  await onboard(p, { rent: '' });
  await p.getByLabel('Amount spent').fill('2000'); await p.getByLabel('Spent on').selectOption('Shopping'); await p.keyboard.press('Enter');
  await expect.poll(() => bal(p)).toBe('₹35,000.00');
  await p.locator('#fab').click(); await p.locator('#fmenu').getByRole('button', { name: 'Add expense' }).click();
  await p.locator('#txf input[name=amount]').fill('2000'); await p.locator('#txf [data-v="Credit card bill"]').click();
  await expect(p.locator('#txf')).toContainText("isn't counted again");
  await p.locator('#txf button[type=submit]').click();
  await expect.poll(() => bal(p)).toBe('₹35,000.00');
  const rep = p.locator('.card', { hasText: 'Where my money went' }).first();
  await expect(rep.locator('.brow')).toHaveCount(1);
  await expect(rep).toContainText('Nothing spent on');
  await expect(p.locator('.banner')).toHaveCount(1);
});
