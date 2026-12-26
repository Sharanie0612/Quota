import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { activityDeviceChoices } from "../lib/activityDevices";
import { activityFilterLabel, activityModelName } from "../lib/activityModels";
import { activityGroupName, type ActivityViewFilters } from "../lib/activityWorkspace";
import type { ActivityGroup, ActivityReport } from "../lib/types";
import type { ActivityRange } from "../lib/activityCharts";
import { IconGear, IconRefresh } from "./icons";
import { Button, Field, Seg } from "./ui";

type Choice = { key: string; label: string };

function ScopeField({ label, all, value, valueLabel, choices, onChange }: {
  label: string;
  all: string;
  value: string;
  valueLabel: string;
  choices: Choice[];
  onChange: (key: string) => void;
}) {
  const missing = value && !choices.some(choice => choice.key === value);
  return <Field label={label}>
    <select className="select" aria-label={"统计" + label} title={valueLabel || all} value={value}
      onChange={event => onChange(event.target.value)}>
      <option value="">{all}</option>
      {choices.map(choice => <option key={choice.key} value={choice.key}>{choice.label}</option>)}
      {missing && <option value={value}>{valueLabel}</option>}
    </select>
  </Field>;
}

function ActivityModelMenu({ value, valueLabel, choices, disabled, onChange }: {
  value: string;
  valueLabel: string;
  choices: Choice[];
  disabled: boolean;
  onChange: (key: string) => void;
}) {
  const panelId = useId();
  const valueId = panelId + "-value";
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const visible = choices.filter(choice => choice.label.toLowerCase().includes(term.trim().toLowerCase()));

  useEffect(() => {
    if (open) search.current?.focus();
  }, [open]);

  const show = () => {
    setTerm("");
    setOpen(!open);
  };
  const close = (focus = true) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  const onExit = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) close(false);
  };
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowDown" ? index + 1 : index < 0 ? buttons.length - 1 : index - 1;
    if (next < 0) {
      event.preventDefault();
      search.current?.focus();
    } else if (buttons[next]) {
      event.preventDefault();
      buttons[next].focus();
    }
  };

  return <div className="activity-filter-menu" onBlur={onExit}>
    <button ref={trigger} className="select activity-filter-trigger" type="button" disabled={disabled}
      aria-label="模型" aria-describedby={valueId} aria-expanded={open} aria-controls={open ? panelId : undefined}
      onClick={show}>
      <span id={valueId} title={valueLabel}>{valueLabel}</span>
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
        <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    </button>
    {open && <div id={panelId} ref={panel} role="dialog" aria-label="模型选项" className="activity-filter-options" onKeyDown={onKeys}>
      <input className="input" ref={search} type="search" aria-label="搜索模型"
        placeholder="搜索模型" value={term} onChange={event => setTerm(event.target.value)} />
      <div className="activity-filter-option-list">
        {visible.map(option => <button key={option.key} type="button" className="activity-filter-option" aria-pressed={option.key === value}
          onClick={() => { onChange(option.key); close(); }}>{option.label}</button>)}
        {!visible.length && <div className="activity-filter-no-results">没有匹配的型号</div>}
      </div>
    </div>}
  </div>;
}

const periods = [
  {value:"0",label:"全部历史"}, {value:"7",label:"7 天"}, {value:"30",label:"30 天"},
  {value:"90",label:"90 天"}, {value:"365",label:"1 年"},
];
const compareLabel = (a: Choice, b: Choice) => a.label.localeCompare(b.label,"zh-CN");

export function ActivityFiltersBar({ value, choices, classifiedChoices, models, range, loading, busy, onChange, onClearRange, onRefresh, onOpenSources }: {
  value: ActivityViewFilters;
  choices: ActivityReport | undefined | null;
  classifiedChoices: ActivityReport["classification"];
  models: ActivityGroup[];
  range: ActivityRange | null;
  loading: boolean;
  busy: boolean;
  onChange: (value: ActivityViewFilters) => void;
  onClearRange: () => void;
  onRefresh: () => void;
  onOpenSources?: () => void;
}) {
  const { classification, days, model, launcher, environment } = value;
  const { group, software = "" } = classification;
  const vendors = (classifiedChoices?.categories ?? [])
    .filter(row => row.key.startsWith("official/"))
    .map(({key}) => ({key,label:activityGroupName(key)})).sort(compareLabel);
  const softwareLabel = (id: string) => activityGroupName("software/" + id);
  const agents = (classifiedChoices?.softwares ?? [])
    .map(({key}) => ({key,label:softwareLabel(key)}))
    .sort((a,b) => Number(a.key === "other") - Number(b.key === "other") || compareLabel(a,b));

  const names = new Map<string, number>();
  for (const row of models) {
    const name = activityModelName(row.key);
    names.set(name, (names.get(name) ?? 0) + 1);
  }
  const modelLabel = (key: string) => {
    const name = activityModelName(key);
    return (names.get(name) ?? 0) > 1 ? activityFilterLabel(key) : name || "未知模型";
  };
  const modelChoices = models.map(({key}) => ({key,label:modelLabel(key)})).sort(compareLabel);
  const deviceIds = new Set((choices?.facets?.environments ?? choices?.byDevice ?? []).map(row => row.key));
  if (choices?.options?.deviceId) deviceIds.add(choices.options.deviceId);
  if (environment) deviceIds.add(environment);
  const namesById = new Map(choices?.devices.map(device => [device.id, device.name]));
  const devices = activityDeviceChoices([...deviceIds].map(id => ({
    id,
    name: namesById.get(id) || (id === choices?.options?.deviceId ? choices?.options?.deviceName : "") || "",
  })), choices?.options).filter(device => deviceIds.has(device.id))
    .map(device => ({key:device.id,label:device.label}));
  const status = loading ? "正在读取统计…" : choices?.updatedAt ? "采集于 " + new Date(choices.updatedAt).toLocaleString("zh-CN") : "尚未采集";
  const patch = (change: Partial<ActivityViewFilters>) => onChange({...value, ...change});
  const hasFilters = !!(group || software || model || launcher || environment || range);

  return <section className="card activity-controls activity-filter-card" aria-label="活动筛选与采集">
    <div className="activity-controls-main">
      <Seg value={days} options={periods} onChange={next => patch({days:next,model:""})}/>
      <div className="activity-controls-actions">
        <Button variant="primary" disabled={busy} onClick={onRefresh}>
          <IconRefresh size={14} className={busy ? "spin" : ""}/>{busy ? "更新中…" : "更新用量"}
        </Button>
        <Button variant="quiet" onClick={onOpenSources}><IconGear size={15}/>采集来源</Button>
      </div>
    </div>
    <div className="activity-visible-filters">
      <ScopeField label="模型厂商" all="全部厂商" value={group} valueLabel={activityGroupName(group)} choices={vendors}
        onChange={next => patch({classification:{...classification,group:next},model:""})}/>
      <ScopeField label="软件" all="全部软件" value={software} valueLabel={software ? softwareLabel(software) : ""} choices={agents}
        onChange={next => patch({classification:{...classification,software:next},model:""})}/>
      <ScopeField label="设备" all="全部设备" value={environment} valueLabel={devices.find(device => device.key === environment)?.label ?? ""}
        choices={devices} onChange={next => patch({environment:next,model:""})}/>
      <Field label="模型">
        <ActivityModelMenu value={model} valueLabel={model ? modelLabel(model) : "全部模型"}
          choices={[{key:"",label:"全部模型"}, ...modelChoices]} disabled={loading && !modelChoices.length}
          onChange={next => patch({model:next})}/>
      </Field>
    </div>
    <div className="activity-controls-context">
      <button type="button" className="activity-multica-filter" aria-pressed={launcher === "multica"}
        onClick={() => patch({launcher:launcher ? "" : "multica",model:""})} title="仅查看由 Multica 调度的用量">仅 Multica</button>
      {range && <Button size="sm" variant="quiet" onClick={onClearRange}>{range.from === range.to ? range.from : range.from + " — " + range.to} ×</Button>}
      {hasFilters && <Button size="sm" variant="quiet" onClick={() => {
        patch({classification:{group:"",software:""},model:"",launcher:"",environment:""});
        onClearRange();
      }}>清空筛选</Button>}
      <span className="activity-collection-status" role="status">{status}</span>
    </div>
  </section>;
}
