import { useLayoutEffect, useRef } from "react";
import type { ActivityReport } from "../lib/types";
import type { ActivityMetric, ActivityRange } from "../lib/activityCharts";
import { Seg } from "./ui";

const fullNumber = new Intl.NumberFormat("zh-CN");
const compactNumber = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 2 });

function ActivityNumber({ value, compact }: { value?: number; compact: boolean }) {
  const element = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const node = element.current;
    if (!node || compact) return;
    let disposed = false;
    const fit = () => {
      if (disposed) return;
      node.style.fontSize = "";
      const text = node.firstElementChild as HTMLElement;
      const available = node.clientWidth;
      if (!available) return;
      // Measure the actual glyphs, including separators, instead of estimating from digit count.
      for (let attempt = 0; attempt < 3; attempt++) {
        const width = text.getBoundingClientRect().width;
        if (width <= available) break;
        node.style.fontSize = parseFloat(getComputedStyle(node).fontSize) * available / width * 0.99 + "px";
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    void document.fonts.ready.then(fit);
    return () => { disposed = true; observer.disconnect(); node.style.fontSize = ""; };
  }, [value, compact]);
  const full = value == null ? "" : fullNumber.format(value);
  return <b ref={element} title={full}>
    <span className="activity-number-content">
      {value == null ? "—" : !compact ? full : compactNumber.formatToParts(value).map((part, index) =>
        <span key={index} className={part.type === "compact" ? "activity-summary-unit" : undefined}>{part.value}</span>)}
    </span>
  </b>;
}

function cacheLabel(report: ActivityReport | undefined | null) {
  if (!report) return "—";
  const known = report.coverage?.knownCacheInput;
  if (known != null) {
    if (known === 0) return report.totals.tokens.input ? "暂无已知缓存数据" : "暂无输入";
    const cached = (report.cache ?? report.models).reduce((sum, row) => sum + row.tokens.cached, 0);
    return "已知输入命中率 " + (100 * cached / known).toFixed(1) + "%";
  }
  const { cached, input } = report.totals.tokens;
  return input ? "命中率 " + (100 * cached / input).toFixed(1) + "%" : "暂无输入";
}

export function ActivitySummary({ report, range, loading, compact, toggle, metric, setMetric }: {
  report: ActivityReport | null | undefined;
  range: ActivityRange | null;
  loading: boolean;
  compact: boolean;
  toggle: () => void;
  metric: ActivityMetric;
  setMetric: (value: ActivityMetric) => void;
}) {
  const totals = report?.totals;
  const tokens = report?.coverage?.tokenRecords === 0 && totals?.calls ? undefined : totals?.tokens;
  const inputMetric = metric === "input" || metric === "cached" || metric === "uncached";
  const label = range && (range.from === range.to ? range.from : range.from + " — " + range.to);
  const counters = [
    { label: "总 Token", value: tokens?.total, metric: "total" },
    { label: "输入", value: tokens?.input, metric: "input" },
    { label: "输出", value: tokens?.output, metric: "output" },
  ] as const;
  return <>
    <section className="card activity-overview" aria-label="用量概览" aria-busy={loading}>
      <div className="activity-summary-toolbar">
        <h3>用量概览{label && <span className="hint"> · {label}</span>}</h3>
        <button className="activity-number-format" aria-label={compact ? "切换为完整数字" : "切换为简写"} onClick={toggle}>
          <span aria-hidden="true">123</span>{compact ? "简写" : "完整数字"}<span aria-hidden="true">⇄</span>
        </button>
      </div>
      <div className={compact ? "activity-summary" : "activity-summary activity-summary-full"}>
        {counters.map(item => <button key={item.metric}
          className={item.metric === "total" ? "activity-summary-primary" : undefined}
          aria-pressed={item.metric === "input" ? inputMetric : metric === item.metric} onClick={() => setMetric(item.metric)}>
          <span className="activity-summary-label">{item.label}</span>
          <ActivityNumber value={item.value} compact={compact}/>
        </button>)}
        {[{ label: "工具调用", value: totals?.calls }, { label: "会话", value: totals?.sessions }].map(item =>
          <div key={item.label} className="activity-summary-secondary">
            <span className="activity-summary-label">{item.label}</span>
            <ActivityNumber value={item.value} compact={compact}/>
          </div>)}
      </div>
      {inputMetric && <div className="input-cache-controls">
        <Seg value={metric} onChange={setMetric} options={[
          { value: "input", label: "全部输入" }, { value: "cached", label: "缓存命中" }, { value: "uncached", label: "未命中" },
        ]}/>
        <span>{cacheLabel(report)}</span>
      </div>}
    </section>
    {report?.coverage && report.coverage.knownCacheInput < report.coverage.allInput &&
      <p className="hint activity-coverage">部分来源未提供缓存细分，命中率仅按已知缓存输入计算。</p>}
  </>;
}
