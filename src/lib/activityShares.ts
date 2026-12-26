import { activityFilterLabel, activityModelFilter } from './activityModels';
import type { ActivityGroup } from './types';
export interface Share {key:string;name:string;value:number}
export function modelShares(rows: ActivityGroup[]): Share[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const value = row.tokens.total;
    if (!Number.isFinite(value) || value <= 0) continue;
    const key = activityModelFilter(row.key);
    totals.set(key, (totals.get(key) ?? 0) + value);
  }
  return [...totals].map(([key, value]) => ({key, name: activityFilterLabel(key), value}))
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
}
export function cacheShares(rows:ActivityGroup[]):Share[]{
  const input=rows.reduce((sum,row)=>sum+Math.max(0,row.tokens.input||0),0);
  const hit=rows.reduce((sum,row)=>sum+Math.min(Math.max(0,row.tokens.input||0),Math.max(0,row.tokens.cached||0)),0);
  return [{key:'cached',name:'缓存命中',value:hit},{key:'uncached',name:'未命中',value:Math.max(0,input-hit)}];
}
