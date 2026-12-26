import { useCallback, useState } from "react";
import { AccountCard, EmptyAccounts, LowBalanceBanner } from "../components/AccountCard";
import { Button, Notice, Seg } from "../components/ui";
import { useReportQuery } from "../lib/useReportQuery";
import { api } from "../lib/api";
import { money } from "../lib/format";
import { accountGroups, balanceSummary, overviewState } from "../lib/accountOverview";
import type { AccountTrend, AccountView } from "../lib/types";

function SummaryBar({
  accounts,
  trends,
}: {
  accounts: AccountView[];
  trends: Record<string, AccountTrend>;
}) {
  const { totals, decreases } = balanceSummary(accounts, trends);
  const { low: lowCount, failed, pending } = overviewState(accounts);

  return (
    <div className="summary-bar account-summary">
      <div className="stat">
        <span className="stat-label">总余额</span>
        <span className="stat-value">
          {totals.length > 0 ? totals.map(([c, v]) => <span key={c}>{money(v, c)}</span>) : "—"}
        </span>
      </div>
      <div className="stat">
        <span className="stat-label">本月余额净减少</span>
        <span className="stat-value">
          {decreases.length > 0
            ? decreases.map(([c, v]) => <span key={c}>{money(v, c)}</span>)
            : "暂无月初记录"}
        </span>
      </div>
      <div className="stat">
        <span className="stat-label">余额预警</span>
        <span className={`stat-value${lowCount > 0 ? " is-alert" : ""}`}>
          {lowCount > 0 ? `${lowCount} 个账户不足` : failed || pending ? "待确认" : "全部正常"}
        </span>
        {failed || pending ? <span className="hint">{[failed ? `${failed} 个同步异常` : "", pending ? `${pending} 个待查询` : ""].filter(Boolean).join(" · ")}</span> : null}
      </div>
    </div>
  );
}

export function AccountsView({
  accounts,
  loading,
  groups,
  refreshingId,
  error,
  onRetry,
  onRefreshOne,
  onAdd,
  onEdit,
}: {
  accounts: AccountView[];
  loading: boolean;
  groups: ReturnType<typeof accountGroups>;
  refreshingId: string | null;
  error: string;
  onRetry: () => void;
  onRefreshOne: (id: string) => void;
  onAdd: () => void;
  onEdit: (account: AccountView, mode?: "manual") => void;
}) {
  const [filter, setFilter] = useState<"all" | "balances" | "subscriptions" | "attention">("all");
  const readHistory = useCallback(() => api.getBalanceHistory(), [accounts]);
  const history = useReportQuery("balance-history", readHistory, { enabled: !!accounts.length, activity: false });
  const trends = history.data ?? {};
  const issue = error && <Notice tone="error" actions={<Button onClick={onRetry}>重试读取</Button>}>
    读取账户失败，{accounts.length ? "已保留上次结果。" : "请重试。"}{error}
  </Notice>;

  if (loading) {
    return (
      <div className="content-inner">
        <div className="grid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card account-card" style={{ height: 198 }}>
              <div className="skeleton" style={{ height: 34, width: 140 }} />
              <div className="skeleton" style={{ height: 32, width: 180 }} />
              <div className="skeleton" style={{ height: 14, width: "70%" }} />
              <div className="skeleton" style={{ height: 14, width: "50%" }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!accounts.length) {
    return <div className="content-inner">{issue || <EmptyAccounts onAdd={onAdd}/>}</div>;
  }

  const visible = [
    { id: "balances", title: "余额账户", items: groups.balances },
    { id: "subscriptions", title: "订阅账户", items: groups.subscriptions },
    { id: "attention", title: "需关注", items: groups.attention },
  ].filter(group => group.items.length && (filter === "all" ? group.id !== "attention" : group.id === filter));

  return (
    <div className="content-inner">
      {issue}
      {history.error && <Notice tone="warn" actions={<Button onClick={history.reload}>重试读取</Button>}>
        余额历史读取失败，月初记录与趋势可能不完整。
      </Notice>}
      <SummaryBar accounts={accounts} trends={trends}/>
      <div className="account-filters">
        <Seg value={filter} onChange={setFilter} options={[
          { value: "all", label: "全部账户 " + accounts.length },
          { value: "balances", label: "余额账户 " + groups.balances.length },
          { value: "subscriptions", label: "订阅账户 " + groups.subscriptions.length },
          { value: "attention", label: "需关注 " + groups.attention.length },
        ]}/>
      </div>
      {filter === "attention" && <LowBalanceBanner accounts={groups.attention} trends={trends}/>}
      {!visible.length && <div className="empty">
        <h3>{filter === "attention" ? "当前没有需要关注的账户" : "还没有这类账户"}</h3>
        <Button onClick={() => setFilter("all")}>查看全部账户</Button>
      </div>}
      {visible.map(group => <section className="account-group" key={group.id} aria-label={group.title}>
        {filter === "all" && <h3 className="account-group-title">{group.title}<span>{group.items.length} 个</span></h3>}
        <div className="accounts-grid">
          {group.items.map(account => <AccountCard key={account.id} account={account}
            busy={refreshingId === "*" || refreshingId === account.id} refreshBlocked={refreshingId !== null}
            trend={trends[account.id]} onRefresh={() => onRefreshOne(account.id)}
            onEdit={() => onEdit(account)} onUseManual={() => onEdit(account, "manual")}/>)}
        </div>
      </section>)}
    </div>
  );
}
