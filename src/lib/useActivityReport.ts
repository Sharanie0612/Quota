import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errText } from "./api";
import type { ActivityRange } from "./activityCharts";
import type { ActivityFilters } from "./types";
import type { ActivityViewFilters } from "./activityWorkspace";
import { useReportQuery } from "./useReportQuery";

type ActivitySelection = { query: string; range: ActivityRange };

export function useActivityReport({ classification, launcher, environment, days, model }: ActivityViewFilters) {
  const [selection, setSelection] = useState<ActivitySelection | null>(null);
  const filters = useMemo<ActivityFilters>(() => ({ classification, launcher, environment }),
    [classification, launcher, environment]);
  const modelScope = JSON.stringify([filters, days]);
  const categoryScope = JSON.stringify([filters.launcher, filters.environment, days]);
  const query = JSON.stringify([filters, days, model]);
  const read = useCallback(async () => ({
    scope: modelScope,
    categoryScope,
    report: await api.getActivity("", "", Number(days), model, "", "", filters),
  }), [modelScope, categoryScope, filters, days, model]);
  const overview = useReportQuery(query, read, { pollMs: 15_000 });
  const data = overview.data?.report;

  useEffect(() => { setSelection(null); }, [query]);
  const selectRange = (range: ActivityRange | null) => setSelection(range ? { query, range } : null);
  const range = selection?.query === query ? selection.range : null;
  const from = range?.from ?? "";
  const to = range?.to ?? "";
  const readRange = useCallback(() => api.getActivity("", "", Number(days), model, from, to, filters),
    [filters, days, model, from, to]);
  const detail = useReportQuery(JSON.stringify([query, from, to]), readRange, { enabled: !!range, pollMs: 15_000 });

  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState("");
  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.refreshActivity();
      setSyncError("");
      overview.reload();
      detail.reload();
    } catch (error) {
      setSyncError(errText(error));
    } finally {
      setBusy(false);
    }
  };
  return {
    query, range, selectRange, data, loading: overview.loading, readError: overview.error,
    load: overview.reload, rangeError: detail.error, retryRange: detail.reload,
    // Keep the full series for navigating the chart, but give the summary and shares
    // exactly the same selection. Never label full-history totals with a single date.
    detailData: range ? detail.data : data, detailLoading: range ? detail.loading : overview.loading,
    choices: data ?? overview.previous?.report,
    classifiedChoices: data?.classification ??
      (overview.previous?.categoryScope === categoryScope ? overview.previous.report.classification : undefined),
    availableModels: data?.availableModels ?? (overview.previous?.scope === modelScope ? overview.previous.report.availableModels : []) ?? [],
    busy, syncError, refresh,
  };
}
