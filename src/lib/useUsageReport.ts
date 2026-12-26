import { useCallback, useMemo, useState } from "react";
import { api } from "./api";
import { useReportQuery } from "./useReportQuery";
import { expensePortions, vendorNames, vendorRows } from "./vendorCosts";
import { localDay } from "./usageAnalytics";
import { convertedExpense } from "./usageCny";
import type { MonthlyUsageRate, VendorCostReport } from "./types";
import type { UsageRange } from "./usageMonths";

const emptyRates: MonthlyUsageRate[] = [];

function conversionMonths(finance: VendorCostReport | undefined, vendor: string, from: string, to: string) {
  const months = new Set<string>();
  for (const row of finance?.expenses ?? []) {
    if ((vendor && row.vendor !== vendor) || row.currency !== "USD" || row.from > to || row.to < from) continue;
    for (const portion of expensePortions(row, from, to)) months.add(portion.month);
  }
  for (const row of finance?.history ?? []) {
    if ((!vendor || row.vendor === vendor) && row.currency === "USD") {
      months.add(localDay(new Date(row.at * 1000)).slice(0, 7));
    }
  }
  return [...months].sort();
}

export function useUsageReport({ from, to }: UsageRange, vendor: string) {
  const read = useCallback(async () => {
    const [activity, finance] = await Promise.all([
      api.getActivity("", "without-trae", 0, vendor ? "vendor:" + vendor : "", from, to),
      api.getVendorCosts(from, to),
    ]);
    return { activity, finance };
  }, [from, to, vendor]);
  const query = useReportQuery(JSON.stringify([from, to, vendor]), read, { accounts: true });
  const { finance, activity } = query.data ?? {};

  // The rates query has its own key. Activity events need not re-fetch the same months.
  const months = useMemo(() => conversionMonths(finance, vendor, from, to), [finance, vendor, from, to]);
  const fxKey = months.join("|");
  const [fetching, setFetching] = useState(false);
  const readRates = useCallback(async () => {
    setFetching(true);
    try { return await api.getMonthlyUsageFx(fxKey.split("|")); }
    finally { setFetching(false); }
  }, [fxKey]);
  const fx = useReportQuery(fxKey, readRates, { enabled: !!fxKey, activity: false, pollMs: 3_600_000 });
  const rates = fx.data?.rates ?? emptyRates;
  const fxError = fx.error || fx.data?.error || "";
  const missing = finance?.expenses.some(expense => (!vendor || expense.vendor === vendor)
    && expense.currency === "USD" && expense.from <= localDay()
    && convertedExpense(expense, from, to, rates).missingMonths.length > 0);
  const rows = useMemo(() => finance && activity
    ? vendorRows(activity.models, finance, from, to, rates).filter(row => !vendor || row.id === vendor)
    : [], [finance, activity, from, to, rates, vendor]);
  const vendors = Object.entries(vendorNames).filter(([id]) => id === vendor
    || ["custom", "deepseek", "mimo", "moonshot", "zhipu"].includes(id)
    || finance?.expenses.some(expense => expense.vendor === id) || rows.some(row => row.id === id));

  return {
    activity, finance, rows, vendors, error: query.error, loading: query.loading, reload: query.reload,
    rates, months, fxError, missing, fxBusy: !!fxKey && (fx.loading || fetching), refreshFx: fx.reload,
  };
}
