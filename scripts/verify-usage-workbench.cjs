const { openPage } = require('./lib/navigation.cjs');
// Production UI and synthetic financial data. No personal accounts or files.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.QUOTA_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.QUOTA_PREVIEW_URL||'http://127.0.0.1:4187/';
const out=path.resolve(process.env.QUOTA_UI_OUTPUT||'target/usage-simple-ui');fs.mkdirSync(out,{recursive:true});
const {fixtures}=require('./lib/fixtures.cjs');
const {chooseMaterial}=require('./lib/appearance-checks.cjs');
async function noOverflow(page){
  const result=await page.locator('.main').evaluate(main=>{const content=main.querySelector('.content');return {width:main.clientWidth,scroll:main.scrollWidth,contentWidth:content.clientWidth,contentScroll:content.scrollWidth};});
  assert(result.scroll<=result.width+1&&result.contentScroll<=result.contentWidth+1,JSON.stringify(result));
}
async function main(){
  const browser=await chromium.launch({executablePath:process.env.QUOTA_BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});const errors=[],checks=[];
  try{
    const page=await browser.newPage({viewport:{width:1360,height:1000},locale:'zh-CN',timezoneId:'Asia/Shanghai',colorScheme:'light'});page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(fixtures);await page.goto(base);
    const go = name => openPage(page, name);
    const capture=name=>page.screenshot({animations:'disabled',path:path.join(out,name+'.png')});
    const total=value=>page.waitForFunction(value=>document.querySelector('.usage-kpis strong')?.textContent===value,value);
    await go('用量与费用');await total('¥330.5');assert.equal(await page.getByRole('tab',{name:'美元',exact:true}).count(),0);await noOverflow(page);await capture('usage-overview');
    await page.getByLabel('统计厂商',{exact:true}).selectOption('deepseek');await total('¥29.5');await page.getByLabel('统计厂商',{exact:true}).selectOption('');await total('¥330.5');
    await page.getByLabel('统计时间范围',{exact:true}).selectOption('custom');const {month,daysInMonth}=await page.evaluate(()=>{const now=new Date();return{month:now.toLocaleDateString('sv-SE').slice(0,7),daysInMonth:new Date(now.getFullYear(),now.getMonth()+1,0).getDate()};});
    await page.getByLabel('统计开始日期',{exact:true}).fill(month+'-10');await page.getByLabel('统计结束日期',{exact:true}).fill(month+'-14');await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await total('¥330.5');
    await page.getByLabel('统计时间范围',{exact:true}).selectOption('custom');await page.getByLabel('统计开始日期',{exact:true}).fill(month+'-10');await page.getByLabel('统计结束日期',{exact:true}).fill(month+'-14');await page.getByRole('dialog').getByRole('button',{name:'应用日期',exact:true}).click();await total('¥'+(330.5*5/daysInMonth).toFixed(2));
    await page.locator('.usage-analysis').getByRole('button',{name:'导出',exact:true}).click();await page.waitForFunction(()=>!!window.demoExport);const csv=await page.evaluate(()=>window.demoExport.contents);assert(csv.includes('订阅费用人民币'));assert.equal(csv.trim().split('\r\n').length,6);
    await page.getByLabel('统计粒度',{exact:true}).selectOption('week');await page.locator('.usage-analysis-plot svg').focus();await page.keyboard.press('ArrowLeft');await page.getByRole('tooltip').waitFor();
    await page.getByLabel('统计时间范围',{exact:true}).selectOption('all');await page.getByRole('tab',{name:'消费记录',exact:true}).click();await page.locator('.usage-history tbody tr').first().waitFor();assert.equal(await page.locator('.usage-history tbody tr').count(),24);assert.match(await page.locator('.usage-history').innerText(),/原币 \$20/);await page.locator('.toast').waitFor({state:'hidden'});await capture('spending-history');
    const bill=page.locator('.usage-history tbody tr').filter({hasText:'OpenAI / ChatGPT'}).first();await bill.getByRole('button',{name:'编辑',exact:true}).click();await page.getByLabel('订阅实付金额',{exact:true}).fill('25');await page.getByRole('dialog').getByRole('button',{name:'保存支出',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.getByLabel('统计时间范围',{exact:true}).selectOption('month');await page.getByRole('tab',{name:'总览',exact:true}).click();await total('¥366.5');
    await page.getByRole('button',{name:'记录支出',exact:true}).first().click();assert.match(await page.getByRole('dialog').innerText(),/费用类型/);assert(!/高级设置|尚未消费的充值|核实于/.test(await page.getByRole('dialog').innerText()));await capture('record-expense');await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();
    await page.getByRole('tab',{name:'实际单价',exact:true}).click();await page.locator('.vendor-cost-head').first().click();await page.locator('.vendor-cost-card[open] .vendor-model-table').waitFor();await noOverflow(page);checks.push('one RMB total, mixed-currency history, custom-date cancel/apply, month averages, CSV, editing and preserved model costs');
    await page.getByRole('tab',{name:'消费记录',exact:true}).click();
    await bill.getByRole('button',{name:'编辑',exact:true}).click();
    const expenseDialog = page.getByRole('dialog');
    const expenseButton = name => expenseDialog.getByRole('button',{name,exact:true});
    const beginning = expenseDialog.getByLabel('费用开始日期');
    const originalFrom = await beginning.inputValue();
    await beginning.fill(originalFrom.slice(0,8)+'02');
    await expenseButton('删除记录').click();
    assert.ok((await expenseDialog.innerText()).includes('确认删除 '+originalFrom+' 至'));
    await expenseButton('取消删除').click();
    assert.equal(await page.evaluate(()=>window.demoVendorExpenses.length),24);
    await expenseButton('删除记录').click();
    await expenseButton('确认删除').click();
    await expenseDialog.waitFor({state:'hidden'});
    await bill.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>window.demoVendorExpenses.length),23);
    checks.push('deletion confirms the original billing period, can be cancelled and removes only that record');
    await go('设置');await chooseMaterial(page,true);await page.reload();await go('用量与费用');await total('¥330.5');assert.equal(await page.locator('html').getAttribute('data-material'),'frosted');await capture('usage-frosted');
    const glassState=await page.evaluate(()=>({body:getComputedStyle(document.body).backgroundColor,app:getComputedStyle(document.querySelector('.app')).backgroundColor,filter:getComputedStyle(document.querySelector('.sidebar')).backdropFilter,card:getComputedStyle(document.querySelector('.usage-kpis')).backdropFilter}));assert.equal(glassState.body,'rgba(0, 0, 0, 0)');assert(!glassState.app.startsWith('rgba'),JSON.stringify(glassState));assert.match(glassState.filter,/blur/);assert.equal(glassState.card,'none');
    await page.emulateMedia({forcedColors:'active'});await page.waitForFunction(()=>document.documentElement.dataset.material==='solid');assert.equal(await page.locator('.main').evaluate(el=>getComputedStyle(el).backdropFilter),'none');await page.emulateMedia({forcedColors:'none'});await page.waitForFunction(()=>document.documentElement.dataset.material==='frosted');
    await go('设置');await capture('appearance');
    for(const theme of ['Quota','Codex','Claude','VS Code','GitHub'])for(const mode of ['浅色','深色']){const appearance=page.locator('.appearance-settings');await appearance.getByRole('button',{name:new RegExp('^'+theme)}).click();await appearance.getByRole('tab',{name:mode,exact:true}).click();await noOverflow(page);if(theme==='Quota'&&mode==='深色')await capture('appearance-dark');}
    await page.locator('.appearance-settings').getByRole('button',{name:/^Quota/}).click();await page.locator('.appearance-settings').getByRole('tab',{name:'浅色',exact:true}).click();await chooseMaterial(page,false);checks.push('opaque app surface with transparent corners, frosted surfaces, persistence, five palettes in both modes and forced-colors fallback');
    for(const width of [1024,1360]){await page.setViewportSize({width,height:width===1024?768:1000});for(const [name,selector] of [['用量与费用','.usage-kpis'],['输出速度','.speed-summary'],['设置','.appearance-settings'],['AI 模型','.task-page-heading']]){await go(name);await page.locator(selector).waitFor();await noOverflow(page);if(width===1024&&name==='用量与费用')await capture('usage-1024');}await page.getByRole('button',{name:'收起侧边栏',exact:true}).click();await page.locator('.app.sidebar-collapsed').waitFor();await noOverflow(page);await page.getByRole('button',{name:'展开侧边栏',exact:true}).click();}
    await go('AI 模型');
    await page.getByRole('heading',{name:'Intelligence Index vs. Cost per Task',exact:true}).waitFor();
    await page.locator('.task-plot-point').first().waitFor();
    const display=page.getByRole('dialog',{name:'图表显示设置',exact:true});
    await page.getByRole('button',{name:'图表显示设置',exact:true}).click();
    await display.getByRole('button',{name:'列表',exact:true}).click();
    assert.equal(await page.locator('.task-models-list tbody tr').count(),30);
    await page.getByRole('button',{name:'图表显示设置',exact:true}).click();
    await display.getByRole('button',{name:'图表',exact:true}).click();
    await page.locator('.task-scatter[data-measured="true"]').waitFor();
    assert.equal(await page.locator('.scatter-badge').count(),0);
    assert(await page.locator('.task-point-label').count()>5);
    await capture('model-ladder');
    await page.getByRole('button',{name:'图表显示设置',exact:true}).click();
    await display.getByRole('button',{name:'放大图表',exact:true}).click();
    const expanded=page.getByRole('dialog',{name:'模型图表',exact:true});
    await expanded.locator('.task-plot-point').first().waitFor();
    await page.keyboard.press('Escape');
    await expanded.waitFor({state:'hidden'});
    assert.match(await page.locator('.task-cost-chart svg[data-plot-width]').textContent(),/Cost per Task \(USD, Log Scale\)/);
    await go('账户总览');await page.getByRole('button',{name:'添加账户',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'API Key 在哪拿？',exact:true}).waitFor();await page.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();
    await go('输出速度');await page.waitForFunction(()=>document.querySelector('.speed-average-value')?.textContent!=='—');await capture('output-speed');assert.equal(Number(await page.locator('.speed-plot').getAttribute('data-call-count')),96);assert.equal(await page.locator('.speed-plot path').count(),0);assert(await page.locator('.speed-call-canvas canvas').evaluate(el=>{const values=el.getContext('2d').getImageData(0,0,el.width,el.height).data;return values.some((v,i)=>i%4===3&&v>0);}));await page.locator('.speed-plot svg').focus();await page.keyboard.press('ArrowLeft');await page.getByRole('tooltip').waitFor();await page.keyboard.press('Escape');await page.getByRole('tab',{name:'记录',exact:true}).click();await page.locator('.speed-records tbody tr').first().waitFor();assert.equal(await page.locator('.speed-records tbody tr').count(),24);await page.getByRole('button',{name:'显示更多',exact:true}).click();assert.equal(await page.locator('.speed-records tbody tr').count(),96);checks.push('loaded 1024/1360 layouts, 30 separately selectable model releases, expansion, USD per task and all 96 individual calls without lines');
    const missing=await browser.newPage();await missing.addInitScript(fixtures);await missing.addInitScript(()=>{window.demoFxMissing=true;});await missing.goto(base);await missing.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'用量与费用',exact:true}).click();await missing.waitForFunction(()=>document.querySelector('.usage-kpis strong')?.textContent==='待换算');assert(!/¥186.5/.test(await missing.locator('.usage-kpis').innerText()));await missing.close();checks.push('missing FX never presents a partial RMB total as complete');
    const multica = await browser.newPage({viewport:{width:1024,height:768}, locale:'zh-CN'});
    multica.on('pageerror', error => errors.push(error.message));
    await multica.goto(base + '?activityCase=multica');
    await multica.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'Token 活动',exact:true}).click();
    await multica.getByRole('button',{name:'采集来源',exact:true}).click();await multica.getByText('高级采集设置',{exact:true}).click();
    const toggle = multica.getByRole('button',{name:'采集 Multica 本机用量',exact:true});
    const workspace = multica.getByLabel('Multica 工作区',{exact:true});
    const demoWorkspace = 'D:\\demo\\multica\\workspaces';
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');await toggle.click();
    await multica.getByText('工作区位置',{exact:true}).click();await workspace.fill(demoWorkspace);
    await multica.locator('.source-unsaved').getByRole('button',{name:'保存设置',exact:true}).click();
    await multica.locator('.source-unsaved').waitFor({state:'hidden'});
    await multica.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'Token 活动',exact:true}).click();
    await multica.getByRole('button',{name:'采集来源',exact:true}).click();await multica.getByText('高级采集设置',{exact:true}).click();
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');await multica.getByText('工作区位置',{exact:true}).click();assert.equal(await workspace.inputValue(),demoWorkspace);
    await multica.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'Token 活动',exact:true}).click();
    await multica.getByRole('button',{name:'仅 Multica',exact:true}).click();
    await multica.locator('.activity-summary-primary b[title="272,000"]').waitFor();
    assert.equal(await multica.getByRole('button',{name:'仅 Multica',exact:true}).getAttribute('aria-pressed'),'true');
    await noOverflow(multica);
    await multica.close();
    checks.push('Multica source filter and persisted opt-in and workspace at 1024px');
    for(const scenario of ['', 'pending','multiple','stale','paused','idle','error','no-stream']){
      const widget=await browser.newPage({viewport:{width:324,height:276},colorScheme:'light',reducedMotion:'reduce'});widget.on('pageerror',e=>errors.push(e.message));await widget.goto(base+'?window=usage-widget&widgetLiveCase='+scenario);await widget.locator('.widget-value strong').filter({hasNotText:'—'}).waitFor();await widget.mouse.move(-10,-10);await widget.locator('.widget-handle').hover();await widget.locator('.is-expanded').waitFor();await widget.locator('.live-model-phase').filter({hasNotText:'正在连接'}).waitFor();
      assert(!/tokens\/s|片段/.test(await widget.locator('.widget-panel').innerText()));const count=await widget.locator('.task-row').count();assert.equal(count,scenario==='multiple'?2:['stale','paused','idle','error'].includes(scenario)?0:1);if(scenario==='multiple')await widget.screenshot({animations:'disabled',path:path.join(out,'live-widget.png')});assert(await widget.locator('.widget-panel').evaluate(el=>el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth));await widget.locator('.widget-value').focus();await widget.keyboard.press('Escape');await widget.locator('.usage-widget:not(.native-expanded)').waitFor();await widget.close();
    }
    checks.push('task list retained across live states, no misleading speed number, fixed canvas and keyboard collapse');assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'evidence.json'),JSON.stringify({passed:true,kind:'built-frontend-synthetic-data',checks},null,2));console.log(checks.map(row=>'PASS '+row).join('\n'));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
