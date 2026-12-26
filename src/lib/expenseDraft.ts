import type { SubscriptionPrice, VendorExpense } from "./types";
import { localDay } from "./usageAnalytics";
import type { UsageRange } from "./usageMonths";
import { endOfSubscription } from "./vendorCosts";

export type ExpenseKind = "subscription" | "usage" | "both";
export type ExpenseDraft = Omit<VendorExpense, "subscription" | "usage"> & {
  kind: ExpenseKind;
  subscription: string;
  usage: string;
};

export function expenseDraft(range: UsageRange, vendor: string, record?: VendorExpense): ExpenseDraft {
  const first = range.mode === "month" ? range.from : localDay();
  return {
    vendor: record?.vendor ?? vendor,
    from: record?.from ?? first,
    to: record?.to ?? (range.mode === "month" ? range.to : endOfSubscription(first, 1)),
    currency: record?.currency ?? (vendor === "custom" ? "USD" : "CNY"),
    planId: record?.planId ?? null,
    kind: record?.usage == null ? "subscription" : record.subscription == null ? "usage" : "both",
    subscription: record?.subscription?.toString() ?? "",
    usage: record?.usage?.toString() ?? "",
  };
}

export function selectPlan(draft: ExpenseDraft, plan: SubscriptionPrice | undefined): ExpenseDraft {
  if (!plan || plan.vendor !== draft.vendor) return { ...draft, planId: null };
  return {
    ...draft, planId: plan.id, kind: "subscription", subscription: String(plan.amount),
    currency: plan.currency, to: endOfSubscription(draft.from, plan.months),
  };
}

// The preview and save path must agree on which amount fields are currently enabled.
export function expenseInput(draft: ExpenseDraft): VendorExpense {
  const { kind, subscription, usage, ...record } = draft;
  return {
    ...record,
    subscription: kind === "usage" || !subscription.trim() ? null : Number(subscription),
    usage: kind === "subscription" || !usage.trim() ? null : Number(usage),
  };
}

export function expenseError(record: VendorExpense) {
  if (!record.from || !record.to || record.from > record.to) return "请选择有效的费用日期";
  if (record.subscription == null && record.usage == null) return "请填写实付金额";
  const invalid = [record.subscription, record.usage].some(value =>
    value != null && (!Number.isFinite(value) || value < 0 || value > 1e9));
  return invalid ? "请输入有效的非负金额" : "";
}

export function deletedExpense(original: VendorExpense): VendorExpense {
  return { ...original, subscription: null, usage: null, planId: null };
}
