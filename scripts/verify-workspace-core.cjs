// Exercise the built app against synthetic credentials and controlled native replies only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.QUOTA_PLAYWRIGHT_MODULE || 'playwright');
const { openPage } = require('./lib/navigation.cjs');
const base = process.env.QUOTA_PREVIEW_URL || 'http://127.0.0.1:4187/';
const out = path.resolve(process.env.QUOTA_UI_OUTPUT || 'target/workspace-core');

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.QUOTA_BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true,
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 600 }, locale: 'zh-CN', reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base);
    await page.locator('.account-card').first().waitFor();
    const nav = page.getByRole('navigation', { name: '主导航' });
    const button = name => page.getByRole('button', { name, exact: true });
    const dialog = page.getByRole('dialog');
    const go = name => openPage(page, name);
    const more = button('更多工具');
    const providers = dialog.locator('select').first();

    await button('添加账户').click();
    await dialog.getByPlaceholder('粘贴 API Key').fill('synthetic-only');
    await providers.selectOption('moonshot');
    assert.equal(await dialog.getByPlaceholder('粘贴 API Key').inputValue(), '', 'platform switch must clear the previous key');
    await providers.selectOption('custom');
    await dialog.getByRole('tab', { name: '手动记录', exact: true }).click();
    await dialog.getByLabel('手动剩余额度', { exact: true }).fill('0');
    await dialog.getByLabel('账户名称').fill('合成订阅');
    await dialog.getByRole('button', { name: '保存账户' }).click();
    await page.getByText('合成订阅', {exact:false}).first().waitFor();
    await dialog.waitFor({state:'detached'});
    const subscription = page.getByRole('tab',{ name: /^订阅账户/ });
    await subscription.click();
    assert.equal(await page.locator('.account-balance').count(), 0);
    await page.locator('.account-subscription').filter({hasText:'合成订阅'}).waitFor();
    await page.getByRole('tab',{ name: /^需关注/ }).click();
    await page.locator('.account-subscription').filter({hasText:'合成订阅'}).waitFor();
    await page.getByRole('tab',{ name: /^全部账户/ }).click();
    assert.ok(await page.locator('.account-balance').count() > 0);

    assert.deepEqual(await nav.getByRole('button').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label'))),
      ['账户总览', '用量与费用', 'Token 活动', '更多工具', '设置']);
    await page.locator('.toasts .toast').first().waitFor({ state: 'hidden' });
    await page.screenshot({path:path.join(out,'core.png'),animations:'disabled'});
    await more.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'AI 模型');
    await page.keyboard.press('Escape');
    assert.ok(await more.evaluate(n => n === document.activeElement));
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await button('收起侧边栏').click();
    await go('输出速度');
    assert.equal(await nav.locator('[aria-current="page"]').getAttribute('aria-label'), '输出速度');
    await button('展开侧边栏').click();
    await go('AI 模型');
    await more.click();
    assert.equal(await nav.locator('[data-motion-active=true]').getAttribute('aria-label'), '更多工具');
    await go('Token 活动');
    await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'navigate-main', payload: 'output-speed' }));
    await page.getByRole('heading', {name:'输出速度',level:1}).waitFor();
    assert.equal(await more.getAttribute('aria-expanded'), 'true');
    await page.locator('.speed-plot').waitFor();
    await page.screenshot({path:path.join(out,'tools.png'),animations:'disabled'});
    await go('用量与费用');
    await page.locator('.usage-kpis').waitFor();
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await go('设置');
    await page.locator('.appearance-settings').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS core navigation, keyboard, compact sidebar, native deep link, platform isolation, manual zero and account filters');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
