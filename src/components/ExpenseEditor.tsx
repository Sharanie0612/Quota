import { useState } from "react";
import { api, errText } from "../lib/api";
import { toast } from "../lib/store";
import type { MonthlyUsageRate, SubscriptionPrice, VendorExpense } from "../lib/types";
import { cny, convertedExpense } from "../lib/usageCny";
import { deletedExpense, expenseError, expenseInput, selectPlan, type ExpenseDraft, type ExpenseKind } from "../lib/expenseDraft";
import { Button, Field, Modal, Notice } from "./ui";

export function ExpenseEditor({ initial, original, vendors, plans, rates, onSaved, onClose }: {
  initial: ExpenseDraft;
  original: VendorExpense | null;
  vendors: [string, string][];
  plans: SubscriptionPrice[];
  rates: MonthlyUsageRate[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const patch = (change: Partial<ExpenseDraft>) => setDraft(current => ({ ...current, ...change }));
  const { vendor, kind, subscription, usage, currency, from, to, planId } = draft;
  const choices = plans.filter(plan => plan.vendor === vendor);
  const selected = choices.find(plan => plan.id === planId);
  const input = expenseInput(draft);
  const error = expenseError(input);
  const estimate = !error && currency === "USD" ? convertedExpense(input, from, to, rates).total : null;

  async function save(remove = false) {
    if (saving || (remove && !original)) return;
    if (!remove && error) return toast(error, "error");
    setSaving(true);
    try {
      await api.saveVendorExpense(remove && original ? deletedExpense(original) : input, original);
      toast(remove ? "已删除支出" : "已记录支出");
      onSaved();
    } catch (cause) {
      toast(errText(cause), "error");
    } finally {
      setSaving(false);
    }
  }

  return <Modal title={original ? "编辑支出" : "记录支出"} onClose={onClose} dismissible={!saving}
    footer={close => confirming ? <>
      <Button disabled={saving} onClick={() => setConfirming(false)}>取消删除</Button>
      <Button variant="danger" disabled={saving} onClick={() => void save(true)}>确认删除</Button>
    </> : <>
      {original && <Button variant="danger" disabled={saving} onClick={() => setConfirming(true)}>删除记录</Button>}
      <span className="spacer"/>
      <Button disabled={saving} onClick={close}>取消</Button>
      <Button variant="primary" disabled={saving || !from || !to || from > to} onClick={() => void save()}>保存支出</Button>
    </>}>
    {confirming && original && <Notice tone="warn">确认删除 {original.from} 至 {original.to} 的这笔支出？</Notice>}
    <fieldset className="expense-fields" disabled={saving || confirming}>
      <div className="usage-rate-fields">
        <Field label="厂商">
          <select className="select" value={vendor} disabled={!!original} onChange={event => {
            const next = event.target.value;
            patch({ vendor: next, currency: next === "custom" ? "USD" : "CNY", planId: null });
          }}>
            {vendors.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </Field>
        <Field label="费用类型">
          <select className="select" value={kind} onChange={e => patch({ kind: e.target.value as ExpenseKind, planId: null })}>
            <option value="subscription">订阅费</option>
            <option value="usage">按量消费</option>
            <option value="both">订阅与按量</option>
          </select>
        </Field>
      </div>
      <div className="usage-rate-fields">
        {kind !== "usage" && <Field label={kind === "both" ? "订阅实付" : "实付金额"}>
          <input className="input" aria-label="订阅实付金额" type="number" min="0" step="any" autoFocus
            value={subscription} onChange={e => patch({ subscription: e.target.value, planId: null })}/>
        </Field>}
        {kind !== "subscription" && <Field label={kind === "both" ? "按量实付" : "实付金额"}>
          <input className="input" aria-label="按量实付金额" type="number" min="0" step="any"
            value={usage} onChange={e => patch({ usage: e.target.value })}/>
        </Field>}
        <Field label="原币">
          <select className="select" value={currency} onChange={e => patch({ currency: e.target.value, planId: null })}>
            <option value="CNY">人民币 CNY</option><option value="USD">美元 USD</option>
          </select>
        </Field>
      </div>
      <div className="usage-rate-fields">
        <Field label="费用开始日期">
          <input className="input" type="date" value={from} onChange={e => patch({ from: e.target.value, planId: null })}/>
        </Field>
        <Field label="费用结束日期">
          <input className="input" type="date" value={to} min={from} onChange={e => patch({ to: e.target.value, planId: null })}/>
        </Field>
      </div>
      {currency === "USD" && <p className="usage-conversion-preview">
        {estimate != null ? "计入人民币约 " + cny(estimate) : "保存原币金额，按对应月均汇率换算"}
      </p>}
      {kind === "subscription" && <details className="usage-plan-picker">
        <summary>选择已有套餐</summary>
        <select className="select" aria-label="订阅套餐" value={planId ?? ""}
          onChange={e => setDraft(selectPlan(draft, choices.find(plan => plan.id === e.target.value)))}>
          <option value="">手动填写实付</option>
          {choices.map(plan => <option key={plan.id} value={plan.id}>{plan.name} · {plan.currency} {plan.amount}</option>)}
        </select>
        {selected && <Button variant="quiet" size="sm" onClick={() => {
          void api.openExternal(selected.source).catch(cause => toast(errText(cause), "error"));
        }}>查看套餐来源</Button>}
      </details>}
    </fieldset>
  </Modal>;
}
