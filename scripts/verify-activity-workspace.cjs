const { openPage } = require('./lib/navigation.cjs');
// Real production React UI with synthetic source identities and records.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.QUOTA_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.QUOTA_PREVIEW_URL||'http://127.0.0.1:4187/';
const output=path.resolve(process.env.QUOTA_UI_OUTPUT||'target/activity-workspace-ui');fs.mkdirSync(output,{recursive:true});
async function main(){
 const browser=await chromium.launch({executablePath:process.env.QUOTA_BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});const errors=[];const checks=[];
 try{
  const page=await browser.newPage({viewport:{width:1360,height:1000},locale:'zh-CN',timezoneId:'Asia/Shanghai'});page.on('pageerror',e=>errors.push(e.message));
  const go = name => openPage(page, name);
  const total=async(value)=>{await page.locator(`.activity-summary-primary b[title="${value.toLocaleString('zh-CN')}"]`).waitFor();};
  const overflow=async()=>{const value=await page.locator('.main').evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth,content:el.querySelector('.content').clientWidth,contentScroll:el.querySelector('.content').scrollWidth}));assert(value.scroll<=value.client+1&&value.contentScroll<=value.content+1,JSON.stringify(value));};


  const chooseModel=async(option)=>{
    await page.getByRole('button',{name:'模型',exact:true}).click();
    await page.getByRole('dialog',{name:'模型选项',exact:true}).getByRole('button',{name:option,exact:true}).click();
  };
  const vendor=page.getByLabel('统计模型厂商',{exact:true});
  const software=page.getByLabel('统计软件',{exact:true});
  const device=page.getByLabel('统计设备',{exact:true});
  const deviceId='00000000-0000-4000-8000-000000000002';
  const clear=()=>page.getByRole('button',{name:'清空筛选',exact:true}).click();
  await page.goto(base+'?activityCase=workspace');await go('Token 活动');await total(89000);
  assert.equal(await page.locator('.activity-attribution').count(),0);
  for(const filter of [vendor,software,device])assert(await filter.isVisible());
  const dateBar=await page.getByRole('tab',{name:'全部历史',exact:true}).boundingBox();
  assert(dateBar&&dateBar.y<(await vendor.boundingBox()).y);
  for(const name of ['用量概览','模型占比'])assert(await page.getByRole('region',{name,exact:true}).isVisible());
  await page.getByRole('group',{name:/Token 平滑曲线图/}).waitFor();
  await page.getByRole('group',{name:/每日 Token 热力图/}).waitFor();

  await page.getByRole('tab', { name: '7 天', exact: true }).click();
  await total(89000);
  const inactiveDay = page.locator('.heatmap-cell[aria-label*="无使用记录"]').first();
  const day = (await inactiveDay.getAttribute('aria-label')).slice(0, 10);
  await inactiveDay.click();
  await total(0);
  assert.match(await page.locator('.activity-summary-toolbar').innerText(), new RegExp(day));
  await page.getByRole('button', { name: '返回总览' }).click();
  await total(89000);
  await page.getByRole('tab', { name: '全部历史', exact: true }).click();
  await total(89000);
  checks.push('selected days scope the summary and shares together, including empty days');

  assert.deepEqual((await vendor.locator('option').allTextContents()).sort(),['全部厂商','OpenAI','Anthropic','DeepSeek'].sort());
  const agents=await software.locator('option').allTextContents();
  assert.equal(agents.filter(name=>name==='Trae').length,1);
  assert.equal(agents.filter(name=>name==='WorkBuddy').length,1);
  assert(!agents.some(name=>/代理|自定义|接入未知|平台内置/.test(name)));
  for(const [group,amount] of [['official/custom',12000],['official/anthropic',9000],['official/deepseek',1000]]){
    await vendor.selectOption(group);await total(amount);await clear();await total(89000);
  }
  for(const [agent,amount] of [['cursor',6000],['trae',5000],['workbuddy',10000],['qoder',13000],
    ['claude',2500],['antigravity',4500],['other',15000]]){
    await software.selectOption(agent);await total(amount);await clear();await total(89000);
  }
  await page.getByRole('button',{name:'模型',exact:true}).click();
  const query=page.getByRole('searchbox',{name:'搜索模型',exact:true});
  await query.fill('4-6-personal');
  await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await total(4000);
  await clear();await total(89000);
  await page.getByRole('button',{name:/查看全部 .* 个型号/}).click();
  await page.getByRole('button',{name:/^筛选 gpt-6.1-sol · Trae，/}).click();await total(2000);await clear();await total(89000);

  await software.selectOption('workbuddy');await total(10000);
  await chooseModel('gpt-6.1-sol');await total(6000);
  await page.reload();await go('Token 活动');await total(6000);
  await page.evaluate(()=>{
    localStorage.removeItem('quota.activity.filters.v5');
    localStorage.setItem('quota.activity.filters.v4',JSON.stringify({classification:{group:'software/workbuddy'},days:'30',model:'activity:software/workbuddy\u001fgpt-6.1-sol'}));
  });
  await page.reload();await go('Token 活动');await total(6000);
  assert.equal(await software.inputValue(),'workbuddy');
  assert.equal(await page.getByRole('tab',{name:'30 天',exact:true}).getAttribute('aria-selected'),'true');
  await page.evaluate(()=>{
    localStorage.removeItem('quota.activity.filters.v5');
    localStorage.removeItem('quota.activity.filters.v4');
    localStorage.setItem('quota.activity.filters.v3',JSON.stringify({classification:{mode:'vendor',group:'proxy/trae',route:''},days:'0',model:''}));
  });
  await page.reload();await go('Token 活动');await total(5000);await clear();await total(89000);

  await page.getByRole('button',{name:'仅 Multica',exact:true}).click();await total(13000);
  await vendor.selectOption('official/custom');await total(12000);await clear();await total(89000);
  await device.selectOption(deviceId);await total(28000);
  await software.selectOption('qoder');await total(13000);
  await vendor.selectOption('official/anthropic');await total(9000);
  assert.equal(await device.inputValue(),deviceId);
  await page.screenshot({path:path.join(output,'activity-filters.png'),animations:'disabled'});
  await clear();await total(89000);
  await vendor.selectOption('official/custom');await total(12000);
  await software.selectOption('trae');await total(0);await clear();await total(89000);
  checks.push('visible manufacturer, software, and device filters, exact intersections, same-name software totals, migrated preferences, model search and Multica');
  await overflow();await page.screenshot({path:path.join(output,'activity-light.png'),animations:'disabled'});
  await page.getByRole('region',{name:'模型占比',exact:true}).screenshot({path:path.join(output,'model-share.png'),animations:'disabled'});
  await page.setViewportSize({width:1024,height:768});
  for(const filter of [vendor,software,device])assert(await filter.isVisible());
  await overflow();
  await page.getByRole('button',{name:'采集来源',exact:true}).click();await page.getByRole('heading',{name:'采集来源',level:2,exact:true}).waitFor();assert.equal(await page.locator('.settings-section-content:not([hidden]) .activity-source-workspace').count(),1);
  await page.getByText('高级采集设置',{exact:true}).click();const multica=page.getByRole('button',{name:'采集 Multica 本机用量',exact:true});assert.equal(await multica.getAttribute('aria-pressed'),'false');await multica.click();await page.getByText('工作区位置',{exact:true}).click();await page.getByLabel('Multica 工作区',{exact:true}).fill('D:\\demo\\multica_workspaces');await page.locator('.source-unsaved').getByRole('button',{name:'保存设置',exact:true}).click();await page.waitForFunction(()=>window.demoActivityWorkspace?.multicaEnabled===true);assert.equal(await page.getByLabel('Multica 工作区',{exact:true}).inputValue(),'D:\\demo\\multica_workspaces');
  await page.getByLabel('运行环境',{exact:true}).selectOption(deviceId);const included=page.getByRole('button',{name:'纳入统计 Ubuntu 开发机',exact:true});await included.click();await page.locator('.source-unsaved').getByRole('button',{name:'保存设置',exact:true}).click();await page.waitForFunction(()=>window.demoActivityWorkspace?.workspace.environments.find(e=>e.kind==='ssh').included===false);await go('Token 活动');await total(61000);
  assert(await device.isVisible());
  assert.deepEqual(await device.locator('option').allTextContents(),['全部设备','工作电脑']);
  await page.getByRole('button',{name:'采集来源',exact:true}).click();await page.getByRole('button',{name:'＋ 添加环境',exact:true}).click();await page.getByLabel('环境类型',{exact:true}).selectOption('wsl');await page.getByLabel('环境连接目标',{exact:true}).fill('Ubuntu');await page.getByRole('button',{name:'识别环境',exact:true}).click();await page.getByRole('button',{name:'纳入统计 Ubuntu WSL',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'纳入统计 Ubuntu WSL',exact:true}).getAttribute('aria-pressed'),'false');await page.getByRole('button',{name:/显示未启用软件/}).click();assert.equal(await page.getByRole('button',{name:'采集 Claude Code',exact:true}).getAttribute('aria-pressed'),'false');
  await page.locator('.source-unsaved').getByRole('button',{name:'保存设置',exact:true}).click();await page.locator('.source-unsaved').waitFor({state:'hidden'});await page.locator('.toast').waitFor({state:'hidden'});await overflow();await page.screenshot({path:path.join(output,'sources-1024.png'),animations:'disabled'});checks.push('unified source settings, persisted Multica opt-in, excluded SSH affects totals, identified WSL starts unselected, source history retained');
  for(const tab of ['外观与窗口','同步与备份','提醒与更新','关于与安全']){await page.getByRole('navigation',{name:'设置分类'}).getByRole('button',{name:tab,exact:true}).click();await overflow();}
  await page.getByRole('navigation',{name:'设置分类'}).getByRole('button',{name:'外观与窗口',exact:true}).click();await page.locator('.appearance-settings').getByRole('tab',{name:'深色',exact:true}).click();await go('Token 活动');await total(61000);await overflow();await page.screenshot({path:path.join(output,'activity-dark.png'),animations:'disabled'});
  await go('账户总览');await page.getByRole('button',{name:'添加账户',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'API Key 在哪拿？',exact:true}).waitFor();await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();await go('AI 模型');await page.locator('.task-page-heading').waitFor();await overflow();checks.push('1024/1360 light/dark layouts and account form/model page preserved');
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify({checks,errors},null,2));console.log(checks.map(c=>'PASS '+c).join('\n'));
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
