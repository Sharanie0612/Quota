import type { AccountTrend, AccountView, Balance, BalanceAmount } from "./types";

export const isSubscriptionAccount = (account: Pick<AccountView, "provider" | "balanceMode">) =>
  account.provider === "mimo-plan" || account.provider === "custom" || account.balanceMode === "codex";

export function balanceBreakdown(balance: Balance | null, record?: { manualRechargeTotal?: number | null; manualRechargeCurrency?: string | null; manualSpendTotal?: number | null; manualSpendCurrency?: string | null }) {
  const amounts = (balance?.amounts ?? []).filter((item) => Number.isFinite(item.value));
  const fields: { label: string; item: BalanceAmount | undefined }[] = [
    { label: "充值余额", item: amounts.find((item) => ["cash", "charge", "topped_up"].includes(item.kind)) },
    { label: "赠送余额", item: amounts.find((item) => ["granted", "voucher"].includes(item.kind)) },
    { label: "累计充值", item: amounts.find((item) => ["cumulativerecharge", "totalrecharge", "totalrechargeamount"].includes(item.kind.replace(/[_\s-]/g, "").toLowerCase()) || /^(累计充值|累计充值金额|充值总额|总充值金额)$/.test(item.label.trim())) },
  ];
  if (!fields[2].item && record?.manualRechargeTotal != null && Number.isFinite(record.manualRechargeTotal) && record.manualRechargeTotal >= 0 && ["CNY","USD"].includes(record.manualRechargeCurrency ?? "")) fields[2].item = { label:"累计充值（手动记录）", kind:"manual_cumulative_recharge", value:record.manualRechargeTotal, currency:record.manualRechargeCurrency! };
  let spend = amounts.find(item => ["cumulativespend", "totalspendamount", "cumulativeconsumption", "totalconsumption"].includes(item.kind.replace(/[_\s-]/g, "").toLowerCase()) || /^(累计消费|累计消费金额|累计消耗金额|总消费金额)$/.test(item.label.trim()));
  if (!spend && record?.manualSpendTotal != null && Number.isFinite(record.manualSpendTotal) && record.manualSpendTotal >= 0 && ["CNY", "USD"].includes(record.manualSpendCurrency ?? "")) spend = { label: "累计消费（手动记录）", kind: "manual_cumulative_spend", value: record.manualSpendTotal, currency: record.manualSpendCurrency! };
  const primary = new Set([...fields.map((field) => field.item), spend]);
  return { fields, spend, extra: amounts.filter((item) => !primary.has(item)) };
}

export function accountFlags(account: AccountView) {
  const { balance, subscription, balanceError, lastChecked } = account.status;
  const automatic = account.balanceMode !== "manual";
  const low = account.low || balance?.usable === false;
  const failed = automatic && !!balanceError;
  const pending = !subscription && !balanceError && (
    !balance || balance.source === "manual" && automatic && !lastChecked
  );
  return { low, failed, pending, attention: low || failed || pending };
}

export function overviewState(accounts: AccountView[]) {
  let low = 0, failed = 0, pending = 0;
  for (const account of accounts) {
    const flags = accountFlags(account);
    if (flags.low) low++;
    if (flags.failed) failed++;
    if (flags.pending) pending++;
  }
  return { low, failed, pending };
}

export function accountGroups(accounts: AccountView[]) {
  const balances: AccountView[] = [], subscriptions: AccountView[] = [], attention: AccountView[] = [];
  for (const account of accounts) {
    (isSubscriptionAccount(account) ? subscriptions : balances).push(account);
    if (accountFlags(account).attention) attention.push(account);
  }
  return { balances, subscriptions, attention };
}

// A balance drop is a net movement, not a charge. Never mix currencies or estimate
// an opening balance for an account that has no reading at the start of the month.
export function balanceSummary(accounts: AccountView[], trends: Record<string, AccountTrend>, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000;
  const totals = new Map<string, number>(), drops = new Map<string, number>();
  for (const account of accounts) {
    const balance = account.status.balance;
    if (!balance || balance.total === null || !["CNY", "USD", "EUR", "JPY"].includes(balance.currency)) continue;
    const { currency, total } = balance;
    totals.set(currency, (totals.get(currency) ?? 0) + total);
    const points = trends[account.id]?.points;
    if (!points || points.length < 2) continue;
    let opening: number | undefined;
    for (const point of points) {
      if (point.t > start) break;
      opening = point.v;
    }
    if (opening !== undefined) drops.set(currency, (drops.get(currency) ?? 0) + (opening - total));
  }
  const decreases = Array.from(drops, ([unit, value]): [string, number] => [unit, Math.max(0, value)]);
  return { totals: [...totals], decreases };
}
