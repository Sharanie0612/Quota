import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import { api, errText } from "../lib/api";
import { expenseDraft, type ExpenseDraft } from "../lib/expenseDraft";
import { toast } from "../lib/store";
import type { VendorExpense } from "../lib/types";
import { localDay } from "../lib/usageAnalytics";
import { monthRange, restoreUsageRange, shiftMonth, usagePreset, type UsageRange } from "../lib/usageMonths";
import { useUsageReport } from "../lib/useUsageReport";
import { Button, Field, Modal, Notice, Seg } from "../components/ui";
import { IconPlus, IconRefresh } from "../components/icons";
import { UsageOverview } from "../components/UsageOverview";
import { SpendingHistory } from "../components/SpendingHistory";
import { ActualUsagePrices } from "../components/ActualUsagePrices";
import { ExpenseEditor } from "../components/ExpenseEditor";

const rangeKey = "quota-my-usage-range";
function initialRange() {
  try { return restoreUsageRange(localStorage.getItem(rangeKey)); }
  catch { return restoreUsageRange(null); }
}

async function exportCsv(contents: string, suffix: string) {
  try {
    const path = await saveDialog({
      title: "导出当前统计", defaultPath: `Quota-${suffix}-${localDay()}.csv`,
      filters: [{ name: "CSV 报表", extensions: ["csv"] }],
    });
    if (!path) return;
    await api.exportReportCsv(path, contents);
    toast("报表已导出");
  } catch (error) {
    toast(errText(error), "error");
  }
}

export function UsageCostsView({ title }: { title: string }) {
  const [range, setRange] = useState<UsageRange>(initialRange);
  const [tab, setTab] = useState("overview");
  const [vendor, setVendor] = useState("");
  const [busy, setBusy] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [custom, setCustom] = useState<UsageRange | null>(null);
  const [editor, setEditor] = useState<{ initial: ExpenseDraft; original: VendorExpense | null } | null>(null);
  const { from, to } = range;
  const month = from.slice(0, 7);
  const { activity, finance, rows, vendors, error, loading, reload, rates, months, fxError, missing,
    fxBusy, refreshFx } = useUsageReport(range, vendor);

  function applyRange(next: UsageRange) {
    setRange(next);
    try { localStorage.setItem(rangeKey, JSON.stringify(next)); } catch { /* Optional preference. */ }
  }
  function chooseMonth(value: string | null) {
    const dates = value && monthRange(value);
    if (dates) applyRange({ mode: "month", ...dates });
  }
  function openCustom() {
    setCustom(range.mode === "all" ? { ...usagePreset("month"), to: localDay() } : range);
  }
  function openEditor(id = vendor || "custom", record?: VendorExpense) {
    setEditor({ initial: expenseDraft(range, id, record), original: record ?? null });
  }
  const edit = (record: VendorExpense) => openEditor(record.vendor, record);
  const add = () => openEditor();

  async function update() {
    setBusy(true);
    try {
      const result = await Promise.allSettled([api.refreshActivity(), api.refreshAll()]);
      reload();
      if (result.some(row => row.status === "rejected")) toast("部分来源更新失败，请在设置中查看", "error");
    } finally {
      setBusy(false);
    }
  }

  return <div className="content-inner usage-costs usage-simple">
    <header className="usage-heading">
      <h1>{title}</h1>
      <div>
        <Button variant="quiet" aria-label="更新用量与费用" disabled={busy} onClick={update}>
          <IconRefresh size={17} className={busy ? "spin" : ""}/>
        </Button>
        <Button variant="primary" onClick={add}><IconPlus size={16}/>记录支出</Button>
      </div>
    </header>
    <div className="usage-toolbar">
      <div className="usage-date-control">
        {range.mode === "month" ? <>
          <Button variant="quiet" aria-label="上一个月" disabled={!shiftMonth(month, -1)}
            onClick={() => chooseMonth(shiftMonth(month, -1))}>‹</Button>
          <input className="input" aria-label="统计月份" type="month" value={month} onChange={e => chooseMonth(e.target.value)}/>
          <Button variant="quiet" aria-label="下一个月" disabled={!shiftMonth(month, 1)}
            onClick={() => chooseMonth(shiftMonth(month, 1))}>›</Button>
        </> : <Button variant="quiet" onClick={openCustom}>{range.mode === "all" ? "全部历史" : from + " — " + to}</Button>}
      </div>
      <select className="select" aria-label="统计时间范围" value={range.mode}
        onChange={e => e.target.value === "custom" ? openCustom() : applyRange(usagePreset(e.target.value))}>
        <option value="month">按月查看</option>
        <option value="week">近 7 天</option>
        <option value="quarter">近 90 天</option>
        <option value="year">今年</option>
        <option value="all">全部历史</option>
        <option value="custom">自定义日期</option>
      </select>
      <select className="select" aria-label="统计厂商" value={vendor} onChange={event => setVendor(event.target.value)}>
        <option value="">全部厂商</option>
        {vendors.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
      </select>
      <Button size="sm" variant="quiet" onClick={() => setFxOpen(true)}>{fxBusy ? "汇率更新中" : "人民币 · 月均汇率"}</Button>
    </div>
    <div className="usage-view-tabs">
      <Seg value={tab} onChange={setTab} options={[
        { value: "overview", label: "总览" }, { value: "history", label: "消费记录" }, { value: "prices", label: "实际单价" },
      ]}/>
    </div>
    {error && <Notice tone="error" actions={<Button onClick={reload}>重试</Button>}>{error}</Notice>}
    {loading && <section className="card usage-cost-placeholder" role="status">正在读取记录…</section>}
    {fxError && missing && <Notice tone="warn" actions={<Button onClick={refreshFx}>获取汇率</Button>}>
      部分美元支出等待月均汇率，人民币合计暂不显示。
    </Notice>}
    {activity && finance && tab === "overview" && <UsageOverview activity={activity} finance={finance} rows={rows}
      from={from} to={to} vendor={vendor} rates={rates} onAdd={add}
      onVendor={id => { setVendor(id); setTab("prices"); }} onExport={exportCsv}/>}
    {finance && tab === "history" && <SpendingHistory finance={finance} from={from} to={to}
      vendor={vendor} rates={rates} onEdit={edit} onAdd={add} onExport={exportCsv}/>}
    {finance && tab === "prices" && <ActualUsagePrices rows={rows} onRecord={openEditor} onEdit={edit}/>}
    {!!activity?.errors.length && <Notice autoDismiss tone="warn">{activity.errors.join("；")}</Notice>}
    {!!activity?.syncErrors?.length && <Notice autoDismiss tone="warn">{activity.syncErrors.join("；")}</Notice>}
    {custom && <Modal title="选择统计日期" onClose={() => setCustom(null)} footer={close => <>
      <Button onClick={close}>取消</Button>
      <Button variant="primary" disabled={!custom.from || !custom.to || custom.from > custom.to}
        onClick={() => { applyRange({ ...custom, mode: "custom" }); close(); }}>应用日期</Button>
    </>}>
      <div className="usage-rate-fields">
        <Field label="开始日期"><input className="input" type="date" aria-label="统计开始日期" value={custom.from}
          onChange={e => setCustom({ ...custom, from: e.target.value })}/></Field>
        <Field label="结束日期"><input className="input" type="date" aria-label="统计结束日期" value={custom.to} min={custom.from}
          onChange={e => setCustom({ ...custom, to: e.target.value })}/></Field>
      </div>
    </Modal>}
    {fxOpen && <Modal title="人民币换算" onClose={() => setFxOpen(false)} footer={close => <>
      <Button onClick={refreshFx} disabled={fxBusy || !months.length}>重新获取</Button>
      <Button variant="primary" onClick={close}>完成</Button>
    </>}>
      <p>美元费用按所属月份已公布日汇率的平均值折算。本月均值随新报价更新，原币金额保留。</p>
      {fxError && <Notice tone="warn">{fxError}</Notice>}
      <div className="usage-fx-rates">{months.length ? months.map(key => {
        const rate = rates.find(row => row.month === key);
        return <div key={key}><b>{key}</b>
          <span>{rate ? "$1 = ¥" + rate.cnyPerUsd.toFixed(4) : "尚无可用均值"}</span>
          <time>{rate ? "截至 " + rate.date : ""}</time>
        </div>;
      }) : <p>当前范围没有需要换算的美元支出。</p>}</div>
    </Modal>}
    {editor && <ExpenseEditor {...editor} vendors={vendors} plans={finance?.plans ?? []} rates={rates}
      onClose={() => setEditor(null)} onSaved={() => { setEditor(null); reload(); }}/>}
  </div>;
}
