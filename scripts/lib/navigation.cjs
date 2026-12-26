// Use the same disclosure and buttons as a keyboard or pointer user.
async function openPage(page, name) {
  const nav = page.getByRole('navigation', { name: '主导航' });
  const target = nav.getByRole('button', { name, exact: true });
  if (name === 'AI 模型' || name === '输出速度') {
    const more = nav.getByRole('button', { name: '更多工具', exact: true });
    if (await more.getAttribute('aria-expanded') === 'false') await more.click();
  }
  await target.click();
  await page.getByRole('heading', { name, level: 1, exact: true }).waitFor();
  return target;
}

module.exports = { openPage };
