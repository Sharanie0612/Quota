import { useState } from 'react';
import type { ActivityReport } from '../lib/types';
import { cacheShares, modelShares, type Share } from '../lib/activityShares';

const colors=['var(--chart-1)','var(--chart-2)','var(--chart-3)','var(--chart-4)','var(--chart-5)','var(--chart-rest)'];
function Donut({title,rows,format,onChoose,cache=false}:{title:string;rows:Share[];format:(n:number)=>string;onChoose?:(key:string)=>void;cache?:boolean}){
  const [active,setActive]=useState<string|null>(null);
  const total=rows.reduce((sum,row)=>sum+row.value,0);let offset=0;
  const focus=rows.find(row=>row.key===active);
  const percentage=(n:number)=>total?(100*n/total).toFixed(1)+'%':'—';
  return <section className="card activity-share"><h3>{title}</h3><div className="activity-donut" onMouseLeave={()=>setActive(null)}><svg viewBox="0 0 180 180" role="img" aria-label={`${title}：${rows.map(row=>`${row.name} ${percentage(row.value)}`).join('；')}`}><circle cx="90" cy="90" r="65" fill="none" stroke="var(--surface-3)" strokeWidth="19"/>{rows.map((row,i)=>{const length=total?row.value/total*100:0,start=offset;offset+=length;return length>0?<circle key={row.key} cx="90" cy="90" r="65" pathLength="100" fill="none" stroke={colors[i]} strokeWidth={active===row.key?23:19} strokeDasharray={`${Math.max(0,length-(length<100?.55:0))} ${100-Math.max(0,length-(length<100?.55:0))}`} strokeDashoffset={-start} transform="rotate(-90 90 90)" onMouseEnter={()=>setActive(row.key)} onFocus={()=>setActive(row.key)} onBlur={()=>setActive(null)} role={onChoose&&row.key!=="__other__"?"button":undefined} tabIndex={onChoose&&row.key!=="__other__"?0:undefined} aria-label={`${row.name} ${percentage(row.value)}`} onClick={()=>{if(row.key!=="__other__")onChoose?.(row.key);}} onKeyDown={event=>{if(onChoose&&row.key!=="__other__"&&["Enter"," "].includes(event.key)){event.preventDefault();onChoose(row.key);}}}><title>{row.name}：{percentage(row.value)} · {new Intl.NumberFormat('zh-CN').format(row.value)} Token</title></circle>:null;})}</svg><div className="activity-donut-center"><b>{focus?percentage(focus.value):cache?percentage(rows[0]?.value??0):format(total)}</b><span>{focus?.name??(cache?'输入缓存命中率':'Token')}</span></div></div>{!total&&<p className="activity-share-empty">暂无数据</p>}</section>;
}
export function ActivityShares({report, format, onModel, onMetric}: {
  report: ActivityReport; format: (n: number) => string; onModel: (key: string) => void;
  onMetric: (key: 'cached' | 'uncached') => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = modelShares(report.models);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const visible = expanded ? rows : rows.slice(0, 5);
  return <div className="activity-shares">
    <section className="card activity-share activity-model-share" aria-label="模型占比">
      <h3>模型占比</h3>
      {visible.length ? <ol className="model-share-list">{visible.map(row => {
        const percent = row.value * 100 / total;
        const label = percent < 0.1 ? '<0.1%' : `${Number(percent.toFixed(1))}%`;
        return <li key={row.key}><button type="button" onClick={() => onModel(row.key)}
          aria-label={`筛选 ${row.name}，${label}，${row.value.toLocaleString('zh-CN')} Token`}>
          <span className="model-share-name">{row.name}</span><span className="model-share-tokens" title={`${row.value.toLocaleString('zh-CN')} Token`}>{format(row.value)} Token</span>
          <b>{label}</b><span className="model-share-track" aria-hidden="true"><i style={{width:`${percent}%`}}/></span>
        </button></li>;
      })}</ol> : <p className="activity-share-empty">暂无模型用量</p>}
      {rows.length > 5 && <button className="model-share-more" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? '收起' : `查看全部 ${rows.length} 个型号`}
      </button>}
    </section>
    <Donut title="输入缓存" rows={cacheShares(report.cache??report.models)} format={format} cache onChoose={key=>onMetric(key as 'cached'|'uncached')}/>
  </div>;
}
