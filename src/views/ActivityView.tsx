import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useActivityReport, type ActivitySelection } from "../lib/useActivityReport";
import { toast } from "../lib/store";
import { newActivityIssues } from "../lib/activityIssues";
import { defaultActivityView, loadActivityFilters, saveActivityFilters } from "../lib/activityWorkspace";
import { Button, EmptyState, Notice, Seg } from "../components/ui";
import { ActivityCharts } from "../components/ActivityCharts";
import { ActivityShares } from '../components/ActivityShares';
import { ActivityFiltersBar } from "../components/ActivityFiltersBar";
import { IconChart } from "../components/icons";
import type { ActivityFilters } from "../lib/types";
import type { ActivityMetric } from "../lib/activityCharts";
const number = (n: number) => new Intl.NumberFormat("zh-CN").format(n);
function ActivityNumber({value,compact}:{value:number|undefined;compact:boolean}) {
  const element=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const node=element.current;
    if(!node||compact)return;
    let disposed=false;
    const fit=()=>{
      if(disposed)return;
      node.style.fontSize="";
      const text=node.firstElementChild as HTMLElement;
      const available=node.clientWidth;
      if(!available)return;
      // Measure the actual glyphs, including separators, instead of estimating from digit count.
      for(let attempt=0;attempt<3;attempt++){
        const width=text.getBoundingClientRect().width;
        if(width<=available)break;
        node.style.fontSize=`${parseFloat(getComputedStyle(node).fontSize)*available/width*.99}px`;
      }
    };
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(node);
    void document.fonts.ready.then(fit);
    return()=>{disposed=true;observer.disconnect();node.style.fontSize="";};
  },[value,compact]);
  return <b ref={element} title={value==null?"":number(value)}><span className="activity-number-content">{value==null?"—":compact?new Intl.NumberFormat("zh-CN",{notation:"compact",maximumFractionDigits:2}).formatToParts(value).map((part,index)=><span key={index} className={part.type==="compact"?"activity-summary-unit":undefined}>{part.value}</span>):number(value)}</span></b>;
}

export function ActivityView({onOpenSources}:{onOpenSources?:()=>void}) {
  const [view,setView]=useState(loadActivityFilters);
  const {classification,days,model,launcher,environment}=view;
  const filters=useMemo<ActivityFilters>(()=>({classification,launcher,environment}),[classification,launcher,environment]);
  const setModel=(model:string)=>setView(previous=>({...previous,model}));
  const [compactNumbers,setCompactNumbers]=useState(true);
  const format=(n:number)=>compactNumbers?new Intl.NumberFormat("zh-CN",{notation:"compact",maximumFractionDigits:2}).format(n):number(n);
  const [metric,setMetric]=useState<ActivityMetric>("total");
  const [selection,setSelection]=useState<ActivitySelection|null>(null);
  const { query, range, data, detailData, choices, classifiedChoices, availableModels, loading, busy, readError, rangeError, syncError, load, refresh } = useActivityReport(filters, days, model, selection);
  useEffect(()=>{saveActivityFilters(view);},[view]);
  useEffect(()=>{setSelection(null);},[query]);
  useEffect(()=>{if(newActivityIssues([...(data?.errors??[]),...(syncError?[syncError]:[])]))toast("部分来源尚未采集完整，可在采集来源中查看详情。");},[data?.errors,syncError]);
  const totals=data?.totals;
  const unavailableTokens=data?.coverage?.tokenRecords===0&&!!totals?.calls;
  const hasActivity=!!totals&&(totals.tokens.total>0||totals.calls>0||totals.sessions>0);
  return <div className="content-inner activity-page">
    {rangeError&&<Notice tone="error">{rangeError}</Notice>}
    <ActivityFiltersBar value={view} choices={choices} classifiedChoices={classifiedChoices} models={availableModels}
      range={range} loading={loading} busy={busy} onChange={setView} onClearRange={()=>setSelection(null)}
      onRefresh={()=>void refresh()} onOpenSources={onOpenSources}/>
    {readError&&<Notice tone="warn" actions={<Button size="sm" disabled={loading} onClick={()=>void load()}>重试读取</Button>}><b>统计读取未完成</b><div>{readError}</div></Notice>}
    {(data?.errors.length||syncError)?<Notice tone="warn"><b>部分来源尚未采集完整</b><details className="activity-error-details"><summary>查看采集详情</summary><ul>{[...new Set([...(data?.errors??[]),...(syncError?[syncError]:[])])].map(message=><li key={message}>{message}</li>)}</ul></details></Notice>:null}
    <section className="card activity-overview" aria-label="用量概览" aria-busy={loading}>
    <div className="activity-summary-toolbar"><h3>用量概览</h3><button className="activity-number-format" aria-label={compactNumbers?"切换为完整数字":"切换为简写"} onClick={()=>setCompactNumbers(v=>!v)}><span aria-hidden="true">123</span>{compactNumbers?"简写":"完整数字"}<span aria-hidden="true">⇄</span></button></div>
    <div className={`activity-summary${compactNumbers?"":" activity-summary-full"}`}>
      {[{label:"总 Token",value:totals?.tokens.total,key:"total"},{label:"输入",value:totals?.tokens.input,key:"input"},{label:"输出",value:totals?.tokens.output,key:"output"},{label:"工具调用",value:totals?.calls,key:"tools"},{label:"会话",value:totals?.sessions,key:"sessions"}].map(item=>{
        const isMetric=["total","input","output"].includes(item.key);
        const selected=metric===item.key||(item.key==="input"&&["cached","uncached"].includes(metric));
        const Tag=isMetric?'button':'div';
        return <Tag key={item.key} className={item.key==="total"?"activity-summary-primary":isMetric?undefined:"activity-summary-secondary"} aria-pressed={isMetric?selected:undefined} onClick={isMetric?()=>setMetric(item.key as ActivityMetric):undefined}>
          <span className="activity-summary-label">{item.label}</span>
          <ActivityNumber value={unavailableTokens&&isMetric?undefined:item.value} compact={compactNumbers}/>
        </Tag>;
      })}
    </div>
    {["input","cached","uncached"].includes(metric)&&<div className="input-cache-controls"><Seg value={metric} onChange={v=>setMetric(v as ActivityMetric)} options={[{value:"input",label:"全部输入"},{value:"cached",label:"缓存命中"},{value:"uncached",label:"未命中"}]}/><span>{data?.coverage?.knownCacheInput?`已知输入命中率 ${((data.cache??data.models).reduce((sum,r)=>sum+r.tokens.cached,0)/data.coverage.knownCacheInput*100).toFixed(1)}%`:totals?.tokens.input?`命中率 ${(totals.tokens.cached/totals.tokens.input*100).toFixed(1)}%`:"暂无输入"}</span></div>}
    </section>

    {data?.coverage&&data.coverage.knownCacheInput<data.coverage.allInput&&<p className="hint activity-coverage">部分来源未提供缓存细分；命中率仅按已知缓存输入计算。</p>}
    {!data ? <section className="card activity-placeholder" role="status"><p>{loading ? "正在读取当前范围的活动记录…" : "读取失败后可重试；尚未获得统计结果。"}</p></section>
      : !hasActivity ? <section className="card activity-placeholder"><EmptyState icon={<IconChart size={26} />} title="当前范围暂无活动"
        desc={data.updatedAt ? "试试其他厂商、软件、设备或更长的时间范围。" : "点击「更新用量」，读取本机仍保留的历史用量。"}
        action={data.updatedAt ? <Button onClick={() => { setView(defaultActivityView); setSelection(null); }}>查看全部历史</Button> : undefined} /></section>
        : <>
          <div id="activity-charts"><ActivityCharts key={query} rows={["cached","uncached"].includes(metric)?data.cacheDaily??data.daily:data.daily} days={Number(days)} hourly={["cached","uncached"].includes(metric)?data.cacheHourly??data.hourly??[]:data.hourly??[]} format={format} model={model} metric={metric} setMetric={setMetric} range={range} onRange={range=>setSelection(range ? {query,range} : null)} /></div>
          {detailData&&<ActivityShares report={detailData} format={format} onModel={setModel} onMetric={setMetric}/>}
        </>}
  </div>;
}
