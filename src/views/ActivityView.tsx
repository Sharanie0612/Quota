import { useEffect, useState } from "react";
import { ActivityCharts } from "../components/ActivityCharts";
import { ActivityFiltersBar } from "../components/ActivityFiltersBar";
import { ActivityShares } from "../components/ActivityShares";
import { ActivitySummary } from "../components/ActivitySummary";
import { IconChart } from "../components/icons";
import { Button, EmptyState, Notice } from "../components/ui";
import type { ActivityMetric } from "../lib/activityCharts";
import { newActivityIssues } from "../lib/activityIssues";
import { defaultActivityView, loadActivityFilters, saveActivityFilters } from "../lib/activityWorkspace";
import { toast } from "../lib/store";
import { useActivityReport } from "../lib/useActivityReport";

const full = new Intl.NumberFormat("zh-CN");
const compact = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 2 });

export function ActivityView({ onOpenSources }: { onOpenSources?: () => void }) {
  const [view, setView] = useState(loadActivityFilters);
  const [compactNumbers, setCompactNumbers] = useState(true);
  const [metric, setMetric] = useState<ActivityMetric>("total");
  const { query, range, selectRange, data, detailData, detailLoading, choices, classifiedChoices, availableModels,
    loading, busy, readError, rangeError, retryRange, syncError, load, refresh } = useActivityReport(view);
  useEffect(() => { saveActivityFilters(view); }, [view]);
  useEffect(() => {
    if (newActivityIssues([...(data?.errors ?? []), ...(syncError ? [syncError] : [])])) {
      toast("部分来源尚未采集完整，可在采集来源中查看详情。");
    }
  }, [data?.errors, syncError]);

  const issues = [...new Set([...(data?.errors ?? []), ...(syncError ? [syncError] : [])])];
  const totals = data?.totals;
  const hasActivity = totals && (totals.tokens.total > 0 || totals.calls > 0 || totals.sessions > 0);
  const cache = metric === "cached" || metric === "uncached";
  const format = (compactNumbers ? compact : full).format;
  return <div className="content-inner activity-page">
    <ActivityFiltersBar value={view} choices={choices} classifiedChoices={classifiedChoices} models={availableModels}
      range={range} loading={loading} busy={busy} onChange={setView} onClearRange={() => selectRange(null)}
      onRefresh={refresh} onOpenSources={onOpenSources}/>
    {readError && <Notice tone="warn" actions={<Button size="sm" disabled={loading} onClick={load}>重试读取</Button>}>
      <b>统计读取未完成</b><div>{readError}</div>
    </Notice>}
    {rangeError && <Notice tone="error" actions={<Button size="sm" onClick={retryRange}>重试所选日期</Button>}>
      <b>所选日期读取未完成</b><div>{rangeError}</div>
    </Notice>}
    {issues.length > 0 && <Notice tone="warn">
      <b>部分来源尚未采集完整</b>
      <details className="activity-error-details">
        <summary>查看采集详情</summary>
        <ul>{issues.map(message => <li key={message}>{message}</li>)}</ul>
      </details>
    </Notice>}
    <ActivitySummary report={detailData} range={range} loading={detailLoading}
      compact={compactNumbers} toggle={() => setCompactNumbers(value => !value)} metric={metric} setMetric={setMetric}/>
    {!data ? <section className="card activity-placeholder" role="status">
      <p>{loading ? "正在读取当前范围的活动记录…" : "读取失败后可重试，尚未获得统计结果。"}</p>
    </section> : !hasActivity ? <section className="card activity-placeholder">
      <EmptyState icon={<IconChart size={26}/>} title="当前范围暂无活动"
        desc={data.updatedAt ? "试试其他厂商、软件、设备或更长的时间范围。" : "点击「更新用量」，读取本机仍保留的历史用量。"}
        action={data.updatedAt ? <Button onClick={() => { setView(defaultActivityView); selectRange(null); }}>查看全部历史</Button> : undefined}/>
    </section> : <>
      <div id="activity-charts">
        <ActivityCharts key={query} rows={cache ? data.cacheDaily ?? data.daily : data.daily}
          hourly={cache ? data.cacheHourly ?? data.hourly ?? [] : data.hourly ?? []} days={Number(view.days)}
          format={format} model={view.model} metric={metric} setMetric={setMetric} range={range} onRange={selectRange}/>
      </div>
      {detailData && <ActivityShares report={detailData} format={format}
        onModel={model => setView(previous => ({ ...previous, model }))} onMetric={setMetric}/>}
    </>}
  </div>;
}
