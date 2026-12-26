import { useCallback, useRef, useState } from "react";
import { api, errText } from "./api";
import { toast } from "./store";
import type { AccountView } from "./types";
import { useReportQuery } from "./useReportQuery";

const emptyAccounts: AccountView[] = [];

// Native commands and background sync all emit accounts-updated. Only listAccounts
// publishes the sorted, current snapshot. Late command results cannot resurrect a deletion.
export function useAccounts() {
  const { data, loading, error, reload } = useReportQuery("accounts", api.listAccounts, {
    activity: false, accounts: true,
  });
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const active = useRef(false);

  const refresh = useCallback(async <T>(id: string, run: () => Promise<T>, failed: T) => {
    if (active.current) return failed;
    active.current = true;
    setRefreshingId(id);
    try {
      return await run();
    } catch (e) {
      toast(`刷新失败：${errText(e)}`, "error");
      return failed;
    } finally {
      active.current = false;
      setRefreshingId(null);
    }
  }, []);

  const refreshOne = useCallback((id: string) => refresh(id, () => api.refreshAccount(id), null), [refresh]);
  const refreshAll = useCallback(() => refresh("*", async () => {
    await api.refreshAll();
    return true;
  }, false), [refresh]);

  return {
    accounts: data ?? emptyAccounts, loading, error, reload,
    refreshing: refreshingId !== null, refreshingId, refreshOne, refreshAll,
  };
}
