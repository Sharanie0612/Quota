import {useState} from 'react';
import {api,errText} from '../lib/api';
import {useOutputSpeed} from '../lib/useOutputSpeed';
import {Button,Modal,Notice,Seg} from '../components/ui';
import {IconRefresh} from '../components/icons';
import {ModelLogo} from '../components/ModelLogo';
import {OutputSpeedChart,speedColor,speedNumber} from '../components/OutputSpeedChart';

const periods=[
  {value:'today',label:'今天',days:1,minutes:0,grain:3600,grains:[60,300,3600]},
  {value:'week',label:'7天',days:7,minutes:0,grain:86400,grains:[3600,21600,86400]},
  {value:'month',label:'30天',days:30,minutes:0,grain:86400,grains:[21600,86400]},
  {value:'all',label:'全部',days:0,minutes:0,grain:86400,grains:[21600,86400]},
];
const stamp=(at:number)=>new Date(at).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
export function OutputSpeedView({ title, onOpenSources }: { title: string; onOpenSources: () => void }){
  const [period,setPeriod]=useState('week'),[device,setDevice]=useState(''),[model,setModel]=useState('');
  const [view,setView]=useState('trend'),[recordLimit,setRecordLimit]=useState(24),[method,setMethod]=useState(false),[widgetError,setWidgetError]=useState('');
  const range=periods.find(row=>row.value===period)!;
  const {data,error,refresh,refreshing}=useOutputSpeed(device,model,range.days,range.minutes,0);
  const latest=data?.recent[0],summary=data?.summary;
  const changePeriod=(value:string)=>{setPeriod(value);setRecordLimit(24);};
  return <div className="content-inner speed-page speed-trends">
    <header className="speed-page-heading"><div><h1>{title}</h1><p>Codex 已完成响应的非推理输出速度</p></div><div className="speed-page-actions"><Button variant="quiet" size="sm" onClick={()=>void api.getWidgetOptions().then(options=>api.saveWidgetOptions({...options,enabled:true})).catch(e=>setWidgetError(errText(e)))}>查看运行任务</Button><Button variant="quiet" size="sm" onClick={()=>setMethod(true)}>统计说明</Button><Button variant="quiet" aria-label="重新读取输出记录" disabled={refreshing} onClick={()=>void refresh()}><IconRefresh size={17} className={refreshing?'spin':''}/></Button></div></header>
    {error&&<Notice tone="error">{error}</Notice>}{widgetError&&<Notice autoDismiss tone="error">{widgetError}</Notice>}{data?.errors.map(message=><Notice autoDismiss tone="warn" key={message}>{message}</Notice>)}
    <div className="speed-trend-controls"><Seg value={period} onChange={changePeriod} options={periods.map(({value,label})=>({value,label}))}/><div className="speed-scope"><select className="select" aria-label="输出速度模型" value={model} onChange={event=>setModel(event.target.value)}><option value="">全部模型</option>{[...new Set([...(data?.models??[]),...(model?[model]:[])])].map(name=><option key={name}>{name}</option>)}</select><select className="select" aria-label="输出速度设备" value={device} onChange={event=>setDevice(event.target.value)}><option value="">全部设备</option>{data?.devices.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}</select></div></div>
    <section className="card speed-workspace" aria-busy={!data}>
      <div className="speed-summary"><section><span>加权平均输出</span><div><strong className="speed-average-value">{speedNumber(summary?.average)}</strong><span>tokens/s</span></div></section><section><span>最近一次</span><div><strong className="speed-latest-value">{speedNumber(latest?.speed)}</strong><span>tokens/s</span></div></section><section><span>有效输出</span><div><strong className="speed-sample-value">{summary?.samples.toLocaleString()??'—'}</strong><span>次</span></div></section></div>
      {data?.coverage&&<p className="speed-coverage">当前范围有 {data.coverage.outputRecords.toLocaleString('zh-CN')} 条输出记录，其中 {data.coverage.timedRecords.toLocaleString('zh-CN')} 次响应可核实速度。</p>}
      <section className="speed-chart"><div className="speed-chart-heading"><h2>{view==='trend'?'调用趋势':'输出记录'}</h2><div className="speed-chart-tools"><Seg value={view} onChange={setView} options={[{value:'trend',label:'趋势'},{value:'records',label:'记录'}]}/></div></div>
        {!data?<div className="speed-empty" role="status">正在读取趋势…</div>:data.summary.samples?view==='trend'?<OutputSpeedChart data={data} period={period} onSelectModel={name=>setModel(model===name?'':name)}/>:<div className="speed-records"><table><thead><tr><th>完成时间</th><th>模型</th><th>输出 Token</th><th>耗时</th><th>tokens/s</th></tr></thead><tbody>{data.calls.slice(0,recordLimit).map(row=><tr key={row.id}><td>{stamp(row.completedAt)}</td><td><span className="speed-model-name"><ModelLogo name={row.model} size={20}/>{row.model}</span></td><td>{row.outputTokens.toLocaleString('zh-CN')}</td><td>{speedNumber(row.durationMs/1000)} 秒</td><td><b>{speedNumber(row.speed)}</b></td></tr>)}</tbody></table>{data.calls.length>recordLimit&&<Button className="speed-more" variant="quiet" onClick={()=>setRecordLimit(value=>value+100)}>显示更多</Button>}</div>:<div className="speed-empty"><div className="speed-empty-plot"><i/><i/><i/></div><h3>这个范围还没有速度记录</h3><p>{data.coverage?.outputRecords?'已有输出用量，当前记录缺少可核实的完整计时或未达到采样门槛。':data.live?.activeRequests?'有任务正在进行，响应完成后自动更新趋势。':'完成一次具备 Token 用量和计时的输出后，趋势会自动显示。'}</p>{period!=='all'&&<Button variant="quiet" onClick={()=>changePeriod('all')}>查看全部历史</Button>}</div>}
      </section>
    </section>
    {!!data?.byModel.length&&<section className="card speed-models"><div className="speed-models-heading"><h2>模型对比</h2>{model&&<Button variant="quiet" size="sm" onClick={()=>setModel('')}>全部模型</Button>}</div><div className="speed-model-table"><table><thead><tr><th>模型</th><th>平均 tokens/s</th><th>有效输出</th><th>最近记录</th></tr></thead><tbody>{data.byModel.map(row=><tr key={row.model}><td><button onClick={()=>setModel(model===row.model?'':row.model)} aria-label={`查看 ${row.model} 输出速度`} aria-pressed={model===row.model}><i style={{background:speedColor(row.model,data.models)}}/><ModelLogo name={row.model} size={21}/>{row.model}</button></td><td><b>{speedNumber(row.summary.average)}</b></td><td>{row.summary.samples.toLocaleString('zh-CN')} 次</td><td>{stamp(row.latestAt)}</td></tr>)}</tbody></table></div></section>}
    {method&&<Modal title="速度趋势的统计方式" onClose={()=>setMethod(false)} footer={close => <><Button variant="quiet" onClick={onOpenSources}>采集设置</Button><Button onClick={close}>完成</Button></>}><div className="speed-method"><p>每个点使用一条 Codex 响应的已结算用量和文本输出起止时间。同一响应只计一次，计时相互矛盾时留空。</p><p>从输出 Token 扣除推理 Token，再除以文本输出秒数。加权均值使用所有有效响应的 Token 总数和总时长。含工具调用的响应、少于 64 个非推理输出 Token 或计时不足 0.5 秒的响应不参与测速。</p><p>数值反映客户端收到输出的速度，包含传输与缓冲的影响。本机每秒检查新记录，进行中的任务可在悬浮窗查看。</p></div></Modal>}
  </div>;
}
